# Build context is the repo root (the jar embeds games/ and seed/):
#   docker build -f api/Dockerfile .
FROM eclipse-temurin:21-jdk-alpine AS build
WORKDIR /src
COPY games ./games
COPY seed ./seed
COPY api/.mvn ./api/.mvn
COPY api/mvnw api/pom.xml ./api/
RUN chmod +x api/mvnw && cd api && ./mvnw -q -B dependency:go-offline
COPY api/src ./api/src
RUN cd api && ./mvnw -q -B package -DskipTests

FROM eclipse-temurin:21-jre-alpine
RUN addgroup -S arena && adduser -S arena -G arena \
 && mkdir -p /data/uploads && chown arena:arena /data/uploads
WORKDIR /app
COPY --from=build /src/api/target/arena-api.jar app.jar
USER arena
ENV TZ=UTC \
    UPLOAD_DIR=/data/uploads
EXPOSE 8080
ENTRYPOINT ["java", "-Duser.timezone=UTC", "-Xmx256m", "-Xms128m", "-jar", "app.jar"]
