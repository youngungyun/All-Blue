// JSDoc 스캔 스크립트 (jsdoc-check 스킬의 audit-jsdoc 에이전트가 실행)
// 사용: node .claude/skills/jsdoc-check/scripts/jsdoc-scan.mjs [--out <결과 JSON 경로>] <파일...>
// 최상위 선언마다 JSDoc 유무, 선언 바로 위의 // 주석, 태그와 시그니처의 불일치를 찾아 JSON으로 출력한다.
// --out이 있으면 그 파일에(.claude/workspace/ 아래만 허용), 없으면 stdout에 쓴다. 대상 파일은 읽기만 한다.
// 설명이 맞는지 같은 내용 판단은 하지 않는다(에이전트 몫).
import { existsSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const args = process.argv.slice(2);
const outIndex = args.indexOf("--out");
const outPath = outIndex === -1 ? null : args[outIndex + 1];
const files =
  outIndex === -1
    ? args
    : args.filter((_, i) => i !== outIndex && i !== outIndex + 1);
if (files.length === 0 || (outIndex !== -1 && !outPath)) {
  console.error("사용: node jsdoc-scan.mjs [--out <결과 JSON 경로>] <파일...>");
  process.exit(2);
}

// 이 스크립트는 allow 목록에 있으므로 --out으로 설정 파일이나 lockfile을 덮어쓰지 못하게 막는다.
const workspaceDir = resolve(
  fileURLToPath(new URL("../../../workspace/", import.meta.url)),
);
// Windows는 드라이브 문자 대소문자가 섞여도 같은 경로라서 소문자로 맞춰 비교한다.
const normalize = (path) =>
  process.platform === "win32" ? path.toLowerCase() : path;
if (
  outPath &&
  !normalize(resolve(outPath)).startsWith(normalize(workspaceDir + sep))
) {
  console.error("--out은 .claude/workspace/ 아래 경로만 허용합니다.");
  process.exit(2);
}

const findings = [];
const skipped = [];
let declarationCount = 0;

for (const file of files) {
  // 지운 파일이나 디렉터리가 대상 목록에 섞여 들어와도 멈추지 않고 건너뛴다.
  if (!existsSync(file) || !statSync(file).isFile()) {
    skipped.push(file);
    continue;
  }
  const text = readFileSync(file, "utf8");
  const kind = file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const source = ts.createSourceFile(
    file,
    text,
    ts.ScriptTarget.Latest,
    true,
    kind,
  );
  const path = relative(process.cwd(), file).replaceAll("\\", "/");
  const exportedNames = exportListNames(source);

  for (const statement of source.statements) {
    for (const target of declarationsOf(statement)) {
      declarationCount += 1;
      checkDeclaration(path, source, text, target, exportedNames);
    }
  }
}

const result = JSON.stringify(
  {
    files: files.length - skipped.length,
    skipped,
    declarations: declarationCount,
    counts: countByType(findings),
    findings,
  },
  null,
  2,
);
if (outPath) {
  writeFileSync(outPath, `${result}\n`, "utf8");
  console.log(
    `저장: ${outPath} (선언 ${declarationCount}개, 발견 ${findings.length}건)`,
  );
} else {
  console.log(result);
}

// `export { a, b }`, `export default a`처럼 선언과 따로 export한 이름을 모은다.
function exportListNames(source) {
  const names = new Set();
  for (const statement of source.statements) {
    if (
      ts.isExportDeclaration(statement) &&
      !statement.moduleSpecifier &&
      statement.exportClause &&
      ts.isNamedExports(statement.exportClause)
    ) {
      for (const element of statement.exportClause.elements) {
        names.add((element.propertyName ?? element.name).text);
      }
    }
    if (
      ts.isExportAssignment(statement) &&
      ts.isIdentifier(statement.expression)
    ) {
      names.add(statement.expression.text);
    }
  }
  return names;
}

// 검사할 최상위 선언. docNode는 JSDoc을 읽을 노드이고, 변수는 선언에서 읽으면 선언문의 JSDoc이 나온다.
function declarationsOf(statement) {
  if (
    ts.isFunctionDeclaration(statement) ||
    ts.isClassDeclaration(statement) ||
    ts.isInterfaceDeclaration(statement) ||
    ts.isTypeAliasDeclaration(statement) ||
    ts.isEnumDeclaration(statement)
  ) {
    return statement.name
      ? [
          {
            statement,
            docNode: statement,
            name: statement.name.text,
            fn: functionLike(statement),
          },
        ]
      : [];
  }
  if (ts.isVariableStatement(statement)) {
    return statement.declarationList.declarations
      .filter((declaration) => ts.isIdentifier(declaration.name))
      .map((declaration) => ({
        statement,
        docNode: declaration,
        name: declaration.name.text,
        fn: declaration.initializer
          ? functionLike(declaration.initializer)
          : null,
      }));
  }
  return [];
}

function functionLike(node) {
  if (
    ts.isFunctionDeclaration(node) ||
    ts.isArrowFunction(node) ||
    ts.isFunctionExpression(node)
  ) {
    return node;
  }
  return null;
}

function checkDeclaration(
  path,
  source,
  text,
  { statement, docNode, name, fn },
  exportedNames,
) {
  const line =
    source.getLineAndCharacterOfPosition(statement.getStart()).line + 1;
  const exported =
    exportedNames.has(name) ||
    (ts.getModifiers(statement) ?? []).some(
      (modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword,
    );
  const jsDocs = ts.getJSDocCommentsAndTags(docNode).filter(ts.isJSDoc);
  const base = { file: path, line, name, exported };

  if (jsDocs.length === 0) {
    const lineComment = lineCommentAbove(text, statement);
    if (lineComment) {
      findings.push({ ...base, type: "line-comment", detail: lineComment });
    } else if (exported) {
      findings.push({ ...base, type: "missing-jsdoc" });
    }
    return;
  }

  const tags = jsDocs.flatMap((doc) => doc.tags ?? []);
  for (const tag of tags) {
    if (
      (ts.isJSDocParameterTag(tag) || ts.isJSDocReturnTag(tag)) &&
      tag.typeExpression
    ) {
      findings.push({
        ...base,
        type: "type-in-tag",
        detail: `@${tag.tagName.text} ${tag.typeExpression.getText()}`,
      });
    }
  }
  if (!fn) {
    return;
  }

  const params = fn.parameters.map((parameter) =>
    ts.isIdentifier(parameter.name) ? parameter.name.text : null,
  );
  const paramTags = tags
    .filter(ts.isJSDocParameterTag)
    .map((tag) => tag.name.getText());
  for (const tagName of paramTags) {
    const root = tagName.split(".")[0];
    // 구조 분해 매개변수는 이름이 없으므로, 점 표기(options.route)일 때만 구조 분해 매개변수의 것으로 본다.
    const known =
      params.includes(root) || (tagName.includes(".") && params.includes(null));
    if (!known) {
      findings.push({
        ...base,
        type: "unknown-param",
        detail: `@param ${tagName}`,
      });
    }
  }
  if (paramTags.length > 0) {
    const documented = new Set(
      paramTags.map((tagName) => tagName.split(".")[0]),
    );
    for (const param of params) {
      if (param !== null && !documented.has(param)) {
        findings.push({ ...base, type: "missing-param", detail: param });
      }
    }
  }
  if (tags.some(ts.isJSDocReturnTag) && returnsVoid(fn)) {
    findings.push({
      ...base,
      type: "returns-on-void",
      detail: fn.type?.getText() ?? "",
    });
  }
}

// 선언 바로 위(빈 줄 없이)에 붙은 // 주석 줄들을 돌려준다. 없으면 null.
function lineCommentAbove(text, statement) {
  const ranges =
    ts.getLeadingCommentRanges(text, statement.getFullStart()) ?? [];
  const lines = [];
  let end = statement.getStart();
  for (const range of [...ranges].reverse()) {
    const gap = text.slice(range.end, end);
    if (
      range.kind !== ts.SyntaxKind.SingleLineCommentTrivia ||
      /\n\s*\n/.test(gap)
    ) {
      break;
    }
    lines.unshift(text.slice(range.pos, range.end));
    end = range.pos;
  }
  return lines.length > 0 ? lines.join("\n") : null;
}

function returnsVoid(fn) {
  const type = fn.type?.getText().replaceAll(" ", "");
  return type === "void" || type === "Promise<void>";
}

function countByType(items) {
  const counts = {};
  for (const item of items) {
    counts[item.type] = (counts[item.type] ?? 0) + 1;
  }
  return counts;
}
