plugins {
    war
    kotlin("jvm") version "2.4.21"
    kotlin("plugin.serialization") version "2.4.21"
}
tasks.test { useJUnitPlatform() }
repositories { mavenCentral() }
kotlin { jvmToolchain(21) }
dependencies {
    implementation("io.ktor:ktor-server-servlet-jakarta:3.3.3")
    implementation("org.jetbrains.kotlinx:kotlinx-serialization-json:1.9.0")
    providedCompile("jakarta.servlet:jakarta.servlet-api:6.0.0")
    providedCompile("jakarta.websocket:jakarta.websocket-api:2.1.1")
    providedCompile("jakarta.websocket:jakarta.websocket-client-api:2.1.1")
    testImplementation(kotlin("test"))
    testRuntimeOnly("org.junit.platform:junit-platform-launcher:1.12.2")
}
tasks.war {
    from(".") { include("*.js","*.json","*.webp","*.jpg","index.html") }
}

tasks.processTestResources { from("world.json") }
