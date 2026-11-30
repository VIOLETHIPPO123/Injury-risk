# Built by Render from the backend folder; see "Run the container" in the README to build it locally.

# Build: Maven and JDK 21. Tests aren't run here; GitHub Actions runs them on every pull request.
FROM maven:3.9-eclipse-temurin-21 AS build
WORKDIR /build
# Dependencies get their own layer, so a code change doesn't download them again.
COPY pom.xml .
RUN mvn -B -q dependency:go-offline
COPY src/main src/main
RUN mvn -B -q package -Dmaven.test.skip=true

# Run: only a JRE and the jar. Settings and secrets come from environment variables at run time.
FROM eclipse-temurin:21-jre
WORKDIR /app
RUN useradd --system --no-create-home sidelined
COPY --from=build /build/target/backend-*.jar app.jar
USER sidelined
# The heap may use 75% of the container's memory (Render's free tier has 512 MB).
ENTRYPOINT ["java", "-XX:MaxRAMPercentage=75", "-jar", "app.jar"]
