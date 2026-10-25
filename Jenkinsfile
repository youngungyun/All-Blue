// allblue monorepo CI/CD (Multibranch Pipeline + GitLab Branch Source)
//
// - Merge Request          : CI only (backend: gradle check, frontend: lint/format/test/build)
// - Push to a deploy branch: build and deploy on this host (no tests; they already ran on the MR)
// - Only the part that changed runs. A Jenkinsfile change runs both.
//
// main and develop share this host and are told apart by port; nginx proxies each one.

// Branch -> deploy target.
def DEPLOY_TARGETS = [
    main: [
        backendImage           : 'allblue-backend',
        backendContainer       : 'allblue-backend',
        backendPort            : '8080',
        backendProfiles        : 'prod',
        backendEnvCredentialId : 'allblue-backend-env',
        frontendEnvCredentialId: 'allblue-frontend-env',
        frontendDeployDir      : '/var/www/allblue',
    ],
    develop: [
        backendImage           : 'allblue-backend-dev',
        backendContainer       : 'allblue-backend-dev',
        backendPort            : '8081',
        backendProfiles        : 'prod,dev', // dev turns on Swagger and debug logs
        backendEnvCredentialId : 'allblue-backend-dev-env',
        frontendEnvCredentialId: 'allblue-frontend-dev-env',
        frontendDeployDir      : '/var/www/allblue-dev',
        // The develop DB is a separate database on RDS; only Mosquitto runs in Docker on this host
        infraCompose           : 'backend/allblue/docker-compose.yaml',
        infraServices          : 'mosquitto',
        infraRequiredKeys      : ['MQTT_USERNAME', 'MQTT_PASSWORD'],
        backendNetwork         : 'allblue',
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
                                    sh 'chmod +x gradlew && ./gradlew --no-daemon check'
                                }
                            }
                            post {
                                always {
                                    junit allowEmptyResults: true, testResults: "${env.BACKEND_DIR}/build/test-results/test/*.xml"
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
                            steps {
                                dir(env.FRONTEND_DIR) {
                                    sh 'pnpm lint'
                                    sh 'pnpm format:check'
                                    sh 'pnpm test:coverage'
                                    sh 'pnpm build'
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
        // The same env file configures the infra containers. The compose file falls back to local
        // defaults, so the keys must be set explicitly here. Already running containers are left
        // as they are unless their config changed.
        if (target.infraCompose) {
            def keys = target.infraRequiredKeys.join(' ')
            sh """
                for key in ${keys}; do
                    grep -q "^\$key=." "\$BACKEND_ENV_FILE" || { echo "\$key is missing in ${target.backendEnvCredentialId}"; exit 1; }
                done
                docker compose -f ${target.infraCompose} --env-file "\$BACKEND_ENV_FILE" up -d --wait ${target.infraServices}
            """
        }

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

// Each build goes to releases/<sha>-<build>; nginx serves <deployDir>/current, switched atomically.
def deployFrontend(Map target) {
    def deployDir = target.frontendDeployDir
    def releaseDir = "${deployDir}/releases/${env.GIT_COMMIT.take(7)}-${env.BUILD_NUMBER}"

    dir(env.FRONTEND_DIR) {
        withCredentials([file(credentialsId: target.frontendEnvCredentialId, variable: 'FRONTEND_ENV_FILE')]) {
            try {
                sh 'cp "$FRONTEND_ENV_FILE" .env.production.local && pnpm build'
            } finally {
                sh 'rm -f .env.production.local'
            }
        }
        sh """
            mkdir -p ${releaseDir}
            cp -a dist/. ${releaseDir}/
            ln -sfn ${releaseDir} ${deployDir}/current.tmp
            mv -Tf ${deployDir}/current.tmp ${deployDir}/current
            ls -1dt ${deployDir}/releases/* | tail -n +\$((${env.KEEP_RELEASES} + 1)) | xargs -r rm -rf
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
