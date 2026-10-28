// allblue monorepo CI/CD (Multibranch Pipeline + GitLab Branch Source)
//
// - Merge Request          : CI only (backend: gradle check, frontend: lint/format/test/build + Playwright E2E)
// - Push to a deploy branch: build and deploy on this host (no tests; they already ran on the MR)
// - Only the part that changed runs. A Jenkinsfile change runs both.
//
// main and develop share this host and are told apart by port; nginx proxies each one.

// Branch -> deploy target.
def DEPLOY_TARGETS = [
    main: [
        backendImage           : 'allblue-backend',
        backendContainer       : 'allblue-backend',
        backendPort            : '18080',
        backendProfiles        : 'prod',
        backendEnvCredentialId : 'allblue-backend-env',
        frontendEnvCredentialId: 'allblue-frontend-env',
        frontendDeployDir      : '/var/www/allblue-prod',
        backendNetwork         : 'allblue-net',
    ],
    develop: [
        backendImage           : 'allblue-backend-dev',
        backendContainer       : 'allblue-backend-dev',
        backendPort            : '18081',
        backendProfiles        : 'prod,dev', // dev turns on Swagger and debug logs
        backendEnvCredentialId : 'allblue-backend-dev-env',
        frontendEnvCredentialId: 'allblue-frontend-dev-env',
        frontendDeployDir      : '/var/www/allblue-dev',
        // main and develop share the Mosquitto container `mosquitto` on the external network allblue-net
        // (MQTT_BROKER_URL=tcp://mosquitto:1883). The develop DB is a separate database on RDS.
        backendNetwork         : 'allblue-net',
    ],
]

// Path prefixes that trigger each part.
def BACKEND_PATHS = ['backend/']
def FRONTEND_PATHS = ['frontend/']

pipeline {
    agent any

    options {
        disableConcurrentBuilds()
        timeout(time: 30, unit: 'MINUTES')
        buildDiscarder(logRotator(numToKeepStr: '30'))
        timestamps()
    }

    parameters {
        booleanParam(name: 'FORCE_BACKEND', defaultValue: false, description: 'Run the backend pipeline even without changes')
        booleanParam(name: 'FORCE_FRONTEND', defaultValue: false, description: 'Run the frontend pipeline even without changes')
    }

    environment {
        BACKEND_DIR = 'backend/allblue'
        FRONTEND_DIR = 'frontend/allblue'
        GITLAB_CREDENTIALS_ID = 'gitlab-credentials'
        MATTERMOST_CREDENTIALS_ID = 'mattermost-webhook'
        KEEP_RELEASES = '5'
    }

    stages {
        stage('Detect Changes') {
            steps {
                script {
                    env.IS_MR = env.CHANGE_ID ? 'true' : 'false'
                    env.IS_DEPLOY = (!env.CHANGE_ID && DEPLOY_TARGETS.containsKey(env.BRANCH_NAME)) ? 'true' : 'false'

                    def files = changedFiles()
                    def runAll = files == null || files.contains('Jenkinsfile')
                    def active = env.IS_MR == 'true' || env.IS_DEPLOY == 'true'
                    def touches = { prefixes -> files.any { f -> prefixes.any { f.startsWith(it) } } }

                    env.BACKEND_CHANGED = (active && (params.FORCE_BACKEND || runAll || touches(BACKEND_PATHS))).toString()
                    env.FRONTEND_CHANGED = (active && (params.FORCE_FRONTEND || runAll || touches(FRONTEND_PATHS))).toString()

                    echo "MR=${env.IS_MR}, deploy=${env.IS_DEPLOY}, backend=${env.BACKEND_CHANGED}, frontend=${env.FRONTEND_CHANGED}"
                }
            }
        }

        stage('Build') {
            parallel {
                stage('Backend') {
                    when { expression { env.BACKEND_CHANGED == 'true' } }
                    stages {
                        stage('Backend CI') {
                            when { expression { env.IS_MR == 'true' } }
                            tools { jdk 'jdk25' }
                            steps {
                                dir(env.BACKEND_DIR) {
                                    // --continue: keep running Checkstyle and SpotBugs after a test failure so every report exists
                                    sh 'chmod +x gradlew && ./gradlew --no-daemon check --continue'
                                }
                            }
                            post {
                                always {
                                    junit allowEmptyResults: true, testResults: "${env.BACKEND_DIR}/build/test-results/test/*.xml"
                                    // Display only; Gradle check already fails the build on these.
                                    recordCoverage(
                                        id: 'jacoco', name: 'JaCoCo',
                                        tools: [[parser: 'JACOCO', pattern: "${env.BACKEND_DIR}/build/reports/jacoco/test/jacocoTestReport.xml"]],
                                        sourceDirectories: [[path: "${env.BACKEND_DIR}/src/main/java"]],
                                        sourceCodeRetention: 'EVERY_BUILD'
                                    )
                                    recordIssues(
                                        id: 'checkstyle', name: 'Checkstyle',
                                        tools: [checkStyle(pattern: "${env.BACKEND_DIR}/build/reports/checkstyle/main.xml")]
                                    )
                                    // Find Security Bugs writes into the SpotBugs XML; split it by category into two views.
                                    recordIssues(
                                        id: 'spotbugs', name: 'SpotBugs',
                                        tools: [spotBugs(pattern: "${env.BACKEND_DIR}/build/reports/spotbugs/main.xml")],
                                        filters: [excludeCategory('SECURITY')]
                                    )
                                    recordIssues(
                                        id: 'findsecbugs', name: 'Find Security Bugs',
                                        tools: [spotBugs(pattern: "${env.BACKEND_DIR}/build/reports/spotbugs/main.xml")],
                                        filters: [includeCategory('SECURITY')]
                                    )
                                    archiveArtifacts allowEmptyArchive: true, artifacts: "${env.BACKEND_DIR}/build/reports/**"
                                }
                            }
                        }
                        stage('Backend Deploy') {
                            when { expression { env.IS_DEPLOY == 'true' } }
                            steps {
                                script { deployBackend(DEPLOY_TARGETS[env.BRANCH_NAME]) }
                            }
                        }
                    }
                }

                stage('Frontend') {
                    when { expression { env.FRONTEND_CHANGED == 'true' } }
                    tools { nodejs 'node24' }
                    stages {
                        stage('Frontend Install') {
                            steps {
                                dir(env.FRONTEND_DIR) {
                                    sh 'pnpm install --frozen-lockfile'
                                }
                            }
                        }
                        stage('Frontend CI') {
                            when { expression { env.IS_MR == 'true' } }
                            environment {
                                // vite.config.ts writes reports/vitest-junit.xml only when CI is set
                                CI = 'true'
                            }
                            steps {
                                dir(env.FRONTEND_DIR) {
                                    sh 'pnpm lint'
                                    sh 'pnpm format:check'
                                    sh 'pnpm test:coverage'
                                    sh 'pnpm build'
                                }
                            }
                            post {
                                always {
                                    junit allowEmptyResults: true, testResults: "${env.FRONTEND_DIR}/reports/vitest-junit.xml"
                                    // Separate id/name from the backend JaCoCo report
                                    recordCoverage(
                                        id: 'frontend-coverage', name: 'Frontend Coverage',
                                        tools: [[parser: 'COBERTURA', pattern: "${env.FRONTEND_DIR}/coverage/cobertura-coverage.xml"]],
                                        sourceDirectories: [[path: "${env.FRONTEND_DIR}/src"]],
                                        sourceCodeRetention: 'EVERY_BUILD'
                                    )
                                    archiveArtifacts allowEmptyArchive: true, artifacts: "${env.FRONTEND_DIR}/coverage/**"
                                }
                            }
                        }
                        stage('Frontend E2E') {
                            when { expression { env.IS_MR == 'true' } }
                            // Runs inside the official Playwright image so the host needs no browser system libraries.
                            // The tag must match @playwright/test in frontend/allblue/package.json exactly.
                            agent {
                                docker {
                                    image 'mcr.microsoft.com/playwright:v1.64.1-noble'
                                    args '--ipc=host'
                                    reuseNode true
                                }
                            }
                            environment {
                                CI = 'true'
                                COREPACK_ENABLE_DOWNLOAD_PROMPT = '0'
                                // The container runs as the Jenkins user, not root: keep corepack files in the
                                // container's /tmp (writable, discarded with the container, outside the repo).
                                COREPACK_HOME = '/tmp/corepack'
                            }
                            steps {
                                // Reuses node_modules from Frontend Install; corepack provides pnpm for webServer (pnpm dev).
                                // Unstable rather than failed until the E2E suite has proven stable.
                                catchError(buildResult: 'UNSTABLE', stageResult: 'UNSTABLE') {
                                    dir(env.FRONTEND_DIR) {
                                        sh '''
                                            mkdir -p /tmp/corepack/bin
                                            corepack enable --install-directory /tmp/corepack/bin pnpm
                                            PATH="/tmp/corepack/bin:$PATH" pnpm test:e2e
                                        '''
                                    }
                                }
                            }
                            post {
                                always {
                                    junit allowEmptyResults: true, testResults: "${env.FRONTEND_DIR}/reports/e2e-junit.xml"
                                    archiveArtifacts allowEmptyArchive: true, artifacts: "${env.FRONTEND_DIR}/playwright-report/**, ${env.FRONTEND_DIR}/test-results/**"
                                }
                            }
                        }
                        stage('Frontend Deploy') {
                            when { expression { env.IS_DEPLOY == 'true' } }
                            steps {
                                script { deployFrontend(DEPLOY_TARGETS[env.BRANCH_NAME]) }
                            }
                        }
                    }
                }
            }
        }
    }

    post {
        success { notifyMattermost('SUCCESS') }
        failure { notifyMattermost('FAILURE') }
    }
}

// Files changed by this build, or null when they cannot be determined (then everything runs).
def changedFiles() {
    try {
        def base
        if (env.CHANGE_ID) {
            withCredentials([gitUsernamePassword(credentialsId: env.GITLAB_CREDENTIALS_ID)]) {
                sh "git fetch --no-tags origin +refs/heads/${env.CHANGE_TARGET}:refs/remotes/origin/${env.CHANGE_TARGET}"
            }
            base = sh(script: "git merge-base HEAD origin/${env.CHANGE_TARGET}", returnStdout: true).trim()
        } else {
            base = env.GIT_PREVIOUS_SUCCESSFUL_COMMIT
        }
        if (!base) {
            return null
        }
        def out = sh(script: "git diff --name-only ${base} HEAD", returnStdout: true).trim()
        return out ? out.split('\n') as List : []
    } catch (e) {
        echo "Could not detect changes, running everything: ${e.message}"
        return null
    }
}

def deployBackend(Map target) {
    def image = "${target.backendImage}:${env.GIT_COMMIT.take(7)}"
    def name = target.backendContainer

    dir(env.BACKEND_DIR) {
        sh "docker build -t ${image} ."
    }

    def previousImage = sh(
        script: "docker inspect -f '{{.Config.Image}}' ${name} 2>/dev/null || true",
        returnStdout: true
    ).trim()

    withCredentials([file(credentialsId: target.backendEnvCredentialId, variable: 'BACKEND_ENV_FILE')]) {
        runBackendContainer(target, image)
        if (!waitBackendHealthy(target.backendPort)) {
            sh "docker logs --tail 200 ${name} || true"
            if (previousImage) {
                echo "Health check failed, rolling back to ${previousImage}"
                runBackendContainer(target, previousImage)
            }
            error("Backend health check failed for ${image}")
        }
    }

    // Keep the latest images for rollback; images in use are skipped by docker rmi.
    sh """
        docker images ${target.backendImage} --format '{{.Repository}}:{{.Tag}}' \\
            | tail -n +\$((${env.KEEP_RELEASES} + 1)) | xargs -r docker rmi || true
        docker image prune -f
    """
}

// Bound to localhost only; nginx on this host is the public entry point.
def runBackendContainer(Map target, String image) {
    def network = target.backendNetwork ? "--network ${target.backendNetwork}" : ''
    sh """
        docker rm -f ${target.backendContainer} >/dev/null 2>&1 || true
        docker run -d --name ${target.backendContainer} --restart unless-stopped ${network} \\
            --env-file "\$BACKEND_ENV_FILE" \\
            -e SPRING_PROFILES_ACTIVE=${target.backendProfiles} \\
            -p 127.0.0.1:${target.backendPort}:8080 \\
            ${image}
    """
}

def waitBackendHealthy(String port) {
    def status = sh(returnStatus: true, script: """
        for i in \$(seq 1 30); do
            if curl -fsS http://127.0.0.1:${port}/actuator/health | grep -q '"status":"UP"'; then
                exit 0
            fi
            sleep 5
        done
        exit 1
    """)
    return status == 0
}

// nginx serves <deployDir> directly. Assets first, index.html last (via rename), so a request mid-deploy
// never sees an index.html that points at assets that are not there yet.
def deployFrontend(Map target) {
    def deployDir = target.frontendDeployDir

    dir(env.FRONTEND_DIR) {
        withCredentials([file(credentialsId: target.frontendEnvCredentialId, variable: 'FRONTEND_ENV_FILE')]) {
            try {
                sh 'cp "$FRONTEND_ENV_FILE" .env.production.local && pnpm build'
            } finally {
                sh 'rm -f .env.production.local'
            }
        }
        sh """
            mkdir -p ${deployDir}
            rsync -a --delete --exclude index.html dist/ ${deployDir}/
            cp dist/index.html ${deployDir}/index.html.tmp
            mv -f ${deployDir}/index.html.tmp ${deployDir}/index.html
        """
    }
}

def notifyMattermost(String result) {
    def parts = []
    if (env.BACKEND_CHANGED == 'true') {
        parts << 'backend'
    }
    if (env.FRONTEND_CHANGED == 'true') {
        parts << 'frontend'
    }
    // Builds that ran nothing stay quiet; failures are always reported.
    if (result == 'SUCCESS' && parts.isEmpty()) {
        return
    }

    def icon = result == 'SUCCESS' ? ':white_check_mark:' : ':x:'
    def kind = env.IS_DEPLOY == 'true' ? 'Deploy' : 'CI'
    def source = env.CHANGE_ID ? "MR !${env.CHANGE_ID} (${env.CHANGE_BRANCH} -> ${env.CHANGE_TARGET})" : env.BRANCH_NAME
    def scope = parts ? parts.join(', ') : '-'
    def text = "${icon} **${kind} ${result}** ${source} [${scope}] #${env.BUILD_NUMBER}\n${env.BUILD_URL}"

    // Notification problems (e.g. the credential is not registered yet) never fail the build.
    try {
        writeFile file: '.mattermost.json', text: groovy.json.JsonOutput.toJson([text: text])
        withCredentials([string(credentialsId: env.MATTERMOST_CREDENTIALS_ID, variable: 'MM_WEBHOOK')]) {
            sh 'curl -fsS -X POST -H "Content-Type: application/json" --data @.mattermost.json "$MM_WEBHOOK" || true'
        }
    } catch (e) {
        echo "Mattermost notification skipped: ${e.message}"
    }
}
