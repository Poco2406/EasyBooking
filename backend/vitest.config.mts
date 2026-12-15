import { defineConfig } from "vitest/config";

export default defineConfig({
    test: {
        environment: "node",
        include: ["tests/**/*.test.ts"],
        // Chaque fichier démarre sa propre base MongoDB en mémoire :
        // on les exécute l'un après l'autre pour que les mesures de
        // performance ne soient pas faussées par les autres suites.
        fileParallelism: false,
        testTimeout: 30_000,
        hookTimeout: 120_000,
        env: {
            NODE_ENV: "test",
            JWT_SECRET: "test-secret-easybooking-0123456789",
            JWT_EXPIRES_IN: "1h",
            FRONTEND_URL: "http://localhost:5173"
        },
        coverage: {
            provider: "v8",
            include: ["src/**/*.ts"],
            exclude: ["src/server.ts", "src/scripts/**", "src/config/**"],
            reporter: ["text", "html", "json-summary"],
            reportsDirectory: "coverage"
        }
    }
});
