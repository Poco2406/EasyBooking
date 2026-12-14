import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach } from "vitest";
import request from "supertest";
import { Server } from "node:http";
import { AddressInfo } from "node:net";
import { mkdirSync, writeFileSync } from "node:fs";
import { Types } from "mongoose";

import app from "../../src/app";
import Booking from "../../src/models/Booking";
import { IRoom } from "../../src/models/Room";
import { connectTestDb, clearTestDb, closeTestDb } from "../helpers/db";
import { seedRooms, createLoggedAgent, slot, at, ACTIVE_ROOMS_COUNT } from "../helpers/fixtures";

/*
 * Tests de performance : temps de réponse (moyenne, p95, max), débit et stabilité.
 * Un vrai serveur HTTP est démarré une seule fois pour mesurer des conditions réalistes.
 * Les mesures sont exportées dans test-results/performance.json (pour le rapport).
 * Les seuils sont volontairement larges pour un poste de développement.
 */

type Stats = { requests: number; errors: number; avgMs: number; p95Ms: number; maxMs: number; totalMs: number; rps: number };

let server: Server;
let baseUrl: string;
let rooms: Record<string, IRoom>;
const results: Record<string, Stats | Record<string, unknown>> = {};

const percentile = (values: number[], p: number) => {
    const sorted = [...values].sort((a, b) => a - b);
    return sorted[Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1)];
};

const round = (n: number) => Math.round(n * 10) / 10;

/** Lance `total` requêtes avec au plus `concurrency` en parallèle et calcule les statistiques. */
const load = async (
    total: number,
    concurrency: number,
    send: (i: number) => Promise<{ status: number }>
): Promise<Stats> => {
    const times: number[] = [];
    let errors = 0;
    let next = 0;
    const start = performance.now();

    const worker = async () => {
        while (next < total) {
            const i = next++;
            const t = performance.now();
            const res = await send(i);
            times.push(performance.now() - t);
            if (res.status >= 400) errors++;
        }
    };

    await Promise.all(Array.from({ length: concurrency }, worker));
    const totalMs = performance.now() - start;

    return {
        requests: total,
        errors,
        avgMs: round(times.reduce((a, b) => a + b, 0) / times.length),
        p95Ms: round(percentile(times, 95)),
        maxMs: round(Math.max(...times)),
        totalMs: round(totalMs),
        rps: round(total / (totalMs / 1000))
    };
};

/** Insère `count` réservations confirmées réparties sur les chambres et les jours. */
const bulkBookings = async (count: number, userId = new Types.ObjectId()) => {
    const roomIds = Object.values(rooms).map(r => r._id);
    const docs = Array.from({ length: count }, (_, i) => ({
        userId,
        roomId: roomIds[i % roomIds.length],
        startTime: at(2 + Math.floor(i / roomIds.length), 8),
        endTime: at(2 + Math.floor(i / roomIds.length), 10)
    }));
    await Booking.insertMany(docs);
};

beforeAll(async () => {
    await connectTestDb();
    server = app.listen(0);
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

beforeEach(async () => {
    rooms = await seedRooms();
});

afterEach(clearTestDb);

afterAll(async () => {
    server?.close();
    await closeTestDb();
    mkdirSync("test-results", { recursive: true });
    writeFileSync(
        "test-results/performance.json",
        JSON.stringify({ date: new Date().toISOString(), node: process.version, results }, null, 2)
    );
    console.table(Object.fromEntries(
        Object.entries(results).filter(([, v]) => "p95Ms" in v)
    ));
});

describe("Performance — temps de réponse", () => {
    it("PERF-01 : GET /api/health — 200 requêtes, p95 < 50 ms", async () => {
        const stats = await load(200, 1, () => request(baseUrl).get("/api/health"));
        results["PERF-01 health"] = stats;

        expect(stats.errors).toBe(0);
        expect(stats.p95Ms).toBeLessThan(50);
    });

    it("PERF-02 : GET /api/rooms — 100 requêtes simultanées, aucune erreur, p95 < 500 ms", async () => {
        const stats = await load(100, 100, () => request(baseUrl).get("/api/rooms"));
        results["PERF-02 rooms x100 simultanées"] = stats;

        expect(stats.errors).toBe(0);
        expect(stats.p95Ms).toBeLessThan(500);
    });

    it("PERF-03 : recherche de disponibilité avec 2 000 réservations en base, p95 < 300 ms", async () => {
        await bulkBookings(2000);

        const stats = await load(50, 5, () =>
            request(baseUrl).get("/api/rooms/available").query({ startTime: at(10, 8), endTime: at(10, 10), capacity: "2" })
        );
        results["PERF-03 available (2000 résa)"] = stats;

        expect(stats.errors).toBe(0);
        expect(stats.p95Ms).toBeLessThan(300);
    });

    it("PERF-04 : inscription (hachage bcrypt coût 12) < 1 500 ms", async () => {
        let i = 0;
        const stats = await load(5, 1, () =>
            request(baseUrl).post("/api/auth/register").send({ username: `perf${i}`, email: `perf${i++}@test.com`, password: "Password123" })
        );
        results["PERF-04 register"] = stats;

        expect(stats.errors).toBe(0);
        expect(stats.maxMs).toBeLessThan(1500);
    });

    it("PERF-05 : 10 connexions simultanées terminées en moins de 8 s", async () => {
        const { data } = await createLoggedAgent();

        const stats = await load(10, 10, () =>
            request(baseUrl).post("/api/auth/login").send({ email: data.email, password: data.password })
        );
        results["PERF-05 login x10 simultanées"] = stats;

        expect(stats.errors).toBe(0);
        expect(stats.totalMs).toBeLessThan(8000);
    });

    it("PERF-06 : 50 réservations successives, temps moyen < 100 ms", async () => {
        const { agent } = await createLoggedAgent();
        const roomIds = Object.values(rooms).filter(r => r.isActive).map(r => r._id.toString());

        const stats = await load(50, 1, i =>
            agent.post("/api/bookings").send(slot(roomIds[i % roomIds.length], 10, 11, 1 + Math.floor(i / roomIds.length)))
        );
        results["PERF-06 create booking x50"] = stats;

        expect(stats.errors).toBe(0);
        expect(stats.avgMs).toBeLessThan(100);
    });

    it("PERF-07 : historique d'un utilisateur ayant 300 réservations, p95 < 300 ms", async () => {
        const { agent, user } = await createLoggedAgent();
        await bulkBookings(300, new Types.ObjectId(user.id));

        const stats = await load(20, 1, () => agent.get("/api/bookings/my-bookings"));
        results["PERF-07 my-bookings (300)"] = stats;

        const check = await agent.get("/api/bookings/my-bookings");
        expect(check.body.count).toBe(300);
        expect(stats.errors).toBe(0);
        expect(stats.p95Ms).toBeLessThan(300);
    });
});

describe("Performance — débit et stabilité", () => {
    it("PERF-08 : débit de GET /api/rooms ≥ 150 requêtes/s (500 requêtes, 25 en parallèle)", async () => {
        const stats = await load(500, 25, () => request(baseUrl).get("/api/rooms"));
        results["PERF-08 débit rooms"] = stats;

        expect(stats.errors).toBe(0);
        expect(stats.rps).toBeGreaterThanOrEqual(150);
    });

    it("PERF-09 : 1 000 requêtes consécutives sans erreur ni fuite mémoire (< 50 Mo)", async () => {
        global.gc?.();
        const before = process.memoryUsage().heapUsed;

        const stats = await load(1000, 20, i =>
            i % 2 ? request(baseUrl).get("/api/rooms") : request(baseUrl).get(`/api/rooms/${rooms["101"]._id}`)
        );

        global.gc?.();
        const growthMb = round((process.memoryUsage().heapUsed - before) / 1024 / 1024);
        results["PERF-09 endurance x1000"] = stats;
        results["PERF-09 mémoire"] = { heapGrowthMb: growthMb };

        expect(stats.errors).toBe(0);
        expect(growthMb).toBeLessThan(50);
    });

    it("PERF-10 : réservations simultanées sur des chambres différentes toutes acceptées", async () => {
        const users = await Promise.all(Array.from({ length: ACTIVE_ROOMS_COUNT }, () => createLoggedAgent()));
        const roomIds = Object.values(rooms).filter(r => r.isActive).map(r => r._id.toString());

        const responses = await Promise.all(
            users.map((u, i) => u.agent.post("/api/bookings").send(slot(roomIds[i])))
        );

        expect(responses.map(r => r.status)).toEqual(Array(ACTIVE_ROOMS_COUNT).fill(201));
    });

    it("PERF-11 : la recherche de disponibilité utilise un index MongoDB (pas de parcours complet)", async () => {
        await bulkBookings(500);

        const plan = await Booking.find({
            roomId: { $in: Object.values(rooms).map(r => r._id) },
            status: "confirmed",
            startTime: { $lt: new Date(at(5, 10)) },
            endTime: { $gt: new Date(at(5, 8)) }
        }).explain("executionStats") as unknown as { queryPlanner: { winningPlan: unknown }; executionStats: { totalDocsExamined: number } };

        const planText = JSON.stringify(plan.queryPlanner.winningPlan);
        results["PERF-11 plan d'exécution"] = {
            usesIndex: planText.includes("IXSCAN"),
            docsExamined: plan.executionStats.totalDocsExamined
        };

        expect(planText).toContain("IXSCAN");
        expect(planText).not.toContain("COLLSCAN");
    });

    // ANOMALIE CRITIQUE : la vérification du chevauchement (findOne) puis la création (create)
    // ne sont pas atomiques. Sous charge, plusieurs utilisateurs obtiennent la même chambre
    // sur le même créneau (constaté : jusqu'à 10 réservations acceptées sur 10).
    it.fails("PERF-12 [ANOMALIE] : 10 réservations simultanées du même créneau → une seule acceptée", async () => {
        const users = await Promise.all(Array.from({ length: 10 }, () => createLoggedAgent()));
        const s = slot(rooms["101"]._id.toString());

        const responses = await Promise.all(users.map(u => u.agent.post("/api/bookings").send(s)));
        const accepted = responses.filter(r => r.status === 201).length;
        results["PERF-12 course critique"] = { requests: 10, accepted };

        expect(accepted).toBe(1);
    });
});
