import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach } from "vitest";
import request from "supertest";
import jwt from "jsonwebtoken";
import { Types } from "mongoose";

import app from "../../src/app";
import User from "../../src/models/User";
import Booking from "../../src/models/Booking";
import { IRoom } from "../../src/models/Room";
import { connectTestDb, clearTestDb, closeTestDb } from "../helpers/db";
import { seedRooms, createLoggedAgent, userData, slot, VALID_PASSWORD } from "../helpers/fixtures";

const SECRET = process.env.JWT_SECRET as string;
let rooms: Record<string, IRoom>;
let room101: string;

beforeAll(connectTestDb);
beforeEach(async () => {
    rooms = await seedRooms();
    room101 = rooms["101"]._id.toString();
});
afterEach(clearTestDb);
afterAll(closeTestDb);

const PROTECTED_ROUTES: [string, string][] = [
    ["get", "/api/auth/me"],
    ["post", "/api/bookings"],
    ["get", "/api/bookings/my-bookings"],
    ["patch", `/api/bookings/${new Types.ObjectId()}/cancel`]
];

const callWithCookie = (method: string, url: string, token?: string) => {
    const req = (request(app) as unknown as Record<string, (u: string) => request.Test>)[method](url);
    return token ? req.set("Cookie", `token=${token}`) : req;
};

const median = (values: number[]) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];

describe("Sécurité — injections", () => {
    it("SEC-01 : injection NoSQL sur l'e-mail à la connexion refusée (400)", async () => {
        await createLoggedAgent();

        const res = await request(app)
            .post("/api/auth/login")
            .send({ email: { $ne: null }, password: VALID_PASSWORD });

        expect(res.status).toBe(400);
        expect(res.headers["set-cookie"]).toBeUndefined();
    });

    it("SEC-02 : injection NoSQL sur le mot de passe à la connexion refusée (400)", async () => {
        const { data } = await createLoggedAgent();

        const res = await request(app)
            .post("/api/auth/login")
            .send({ email: data.email, password: { $ne: null } });

        expect(res.status).toBe(400);
    });

    it("SEC-03 : injection NoSQL à l'inscription refusée (400), rien n'est créé", async () => {
        const before = await User.countDocuments();

        const res = await request(app)
            .post("/api/auth/register")
            .send({ username: { $gt: "" }, email: "x@test.com", password: VALID_PASSWORD });

        expect(res.status).toBe(400);
        expect(await User.countDocuments()).toBe(before);
    });

    it("SEC-04 : un opérateur MongoDB dans l'identifiant de chambre est refusé (400)", async () => {
        const { agent } = await createLoggedAgent();

        const byPath = await request(app).get(`/api/rooms/${encodeURIComponent('{"$ne":null}')}`);
        const byBody = await agent.post("/api/bookings").send({ ...slot(room101), roomId: { $ne: null } });

        expect(byPath.status).toBe(400);
        expect(byBody.status).toBe(400);
    });
});

describe("Sécurité — mots de passe et données sensibles", () => {
    it("SEC-05 : le hash du mot de passe n'est jamais renvoyé par l'API", async () => {
        const data = userData();
        const reg = await request(app).post("/api/auth/register").send(data);
        const login = await request(app).post("/api/auth/login").send({ email: data.email, password: data.password });
        const me = await request(app).get("/api/auth/me").set("Cookie", login.headers["set-cookie"]![0]);

        for (const res of [reg, login, me]) {
            expect(res.text).not.toMatch(/passwordHash|\$2[aby]\$/);
            expect(res.text).not.toContain(data.password);
        }
    });

    it("SEC-06 : le mot de passe est stocké haché avec bcrypt (coût ≥ 10)", async () => {
        const { data } = await createLoggedAgent();

        const user = await User.findOne({ email: data.email }).select("+passwordHash");
        const [, , cost] = user!.passwordHash.split("$");

        expect(user!.passwordHash).toMatch(/^\$2[aby]\$/);
        expect(Number(cost)).toBeGreaterThanOrEqual(10);
    });

    it("SEC-07 : même message d'erreur pour un e-mail inconnu et un mauvais mot de passe (pas d'énumération)", async () => {
        const { data } = await createLoggedAgent();

        const unknown = await request(app).post("/api/auth/login").send({ email: "inconnu@test.com", password: "Password999" });
        const wrong = await request(app).post("/api/auth/login").send({ email: data.email, password: "Password999" });

        expect(unknown.status).toBe(wrong.status);
        expect(unknown.body).toEqual(wrong.body);
    });

    it("SEC-08 : les champs supplémentaires envoyés à l'inscription sont ignorés (mass assignment)", async () => {
        const forcedId = new Types.ObjectId();
        const data = userData({ _id: forcedId, role: "admin", passwordHash: "$2b$04$fake" });

        const res = await request(app).post("/api/auth/register").send(data);
        const user = await User.findOne({ email: data.email }).select("+passwordHash").lean();

        expect(res.status).toBe(201);
        expect(user!._id.toString()).not.toBe(forcedId.toString());
        expect(user).not.toHaveProperty("role");
        expect(user!.passwordHash).not.toBe("$2b$04$fake");
    });
});

describe("Sécurité — session et cookie", () => {
    it("SEC-09 : le cookie de session est HttpOnly et SameSite=Lax", async () => {
        const res = await request(app).post("/api/auth/register").send(userData());
        const cookie = res.headers["set-cookie"]![0];

        expect(cookie).toMatch(/HttpOnly/i);
        expect(cookie).toMatch(/SameSite=Lax/i);
    });

    it("SEC-10 : en production, le cookie porte l'attribut Secure (HTTPS uniquement)", async () => {
        const previous = process.env.NODE_ENV;
        process.env.NODE_ENV = "production";
        try {
            const res = await request(app).post("/api/auth/register").send(userData());
            expect(res.headers["set-cookie"]![0]).toMatch(/;\s*Secure/i);
        } finally {
            process.env.NODE_ENV = previous;
        }
    });

    it.each(PROTECTED_ROUTES)("SEC-11 : %s %s refuse l'accès sans session (401)", async (method, url) => {
        const res = await callWithCookie(method, url);

        expect(res.status).toBe(401);
    });

    it("SEC-12 : un token signé avec une autre clé est refusé sur toutes les routes protégées", async () => {
        const { user } = await createLoggedAgent();
        const forged = jwt.sign({ userId: user.id }, "cle-de-l-attaquant");

        for (const [method, url] of PROTECTED_ROUTES) {
            const res = await callWithCookie(method, url, forged);
            expect(res.status, `${method} ${url}`).toBe(401);
        }
    });

    it("SEC-13 : un token non signé (alg: none) est refusé", async () => {
        const { user } = await createLoggedAgent();
        const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
        const unsigned = `${b64({ alg: "none", typ: "JWT" })}.${b64({ userId: user.id })}.`;

        const res = await callWithCookie("get", "/api/auth/me", unsigned);

        expect(res.status).toBe(401);
    });

    it("SEC-14 : un token expiré est refusé", async () => {
        const { user } = await createLoggedAgent();
        const expired = jwt.sign({ userId: user.id }, SECRET, { expiresIn: -10 });

        const res = await callWithCookie("get", "/api/auth/me", expired);

        expect(res.status).toBe(401);
    });

    // ANOMALIE : le JWT est "sans état" ; la déconnexion efface le cookie du navigateur
    // mais un token volé avant la déconnexion reste valable jusqu'à son expiration.
    it.fails("SEC-15 [ANOMALIE] : un token copié avant la déconnexion n'est plus accepté après", async () => {
        const reg = await request(app).post("/api/auth/register").send(userData());
        const stolen = /token=([^;]+)/.exec(reg.headers["set-cookie"]![0])![1];
        expect((await callWithCookie("get", "/api/auth/me", stolen)).status).toBe(200);

        await callWithCookie("post", "/api/auth/logout", stolen);
        const res = await callWithCookie("get", "/api/auth/me", stolen);

        expect(res.status).toBe(401);
    });
});

describe("Sécurité — contrôle d'accès aux réservations", () => {
    it("SEC-16 : un utilisateur ne peut pas annuler la réservation d'un autre (IDOR)", async () => {
        const victim = await createLoggedAgent();
        const attacker = await createLoggedAgent();
        const booking = await victim.agent.post("/api/bookings").send(slot(room101));
        const id = booking.body.data._id;

        const res = await attacker.agent.patch(`/api/bookings/${id}/cancel`);

        expect(res.status).toBe(404);
        expect((await Booking.findById(id))!.status).toBe("confirmed");
    });

    it("SEC-17 : un userId envoyé dans le corps est ignoré (impossible de réserver au nom d'un autre)", async () => {
        const victim = await createLoggedAgent();
        const attacker = await createLoggedAgent();

        const res = await attacker.agent
            .post("/api/bookings")
            .send({ ...slot(room101), userId: victim.user.id, status: "cancelled" });

        expect(res.status).toBe(201);
        expect(res.body.data.userId).toBe(attacker.user.id);
        expect(res.body.data.status).toBe("confirmed");
    });

    it("SEC-18 : l'historique ne divulgue jamais les réservations des autres utilisateurs", async () => {
        const a = await createLoggedAgent();
        const b = await createLoggedAgent();
        await a.agent.post("/api/bookings").send(slot(room101));

        const res = await b.agent.get("/api/bookings/my-bookings");

        expect(res.body.count).toBe(0);
    });
});

describe("Sécurité — configuration HTTP", () => {
    it("SEC-19 : les en-têtes de sécurité Helmet sont présents et X-Powered-By est masqué", async () => {
        const res = await request(app).get("/api/health");

        expect(res.headers["x-content-type-options"]).toBe("nosniff");
        expect(res.headers["x-frame-options"]).toBe("SAMEORIGIN");
        expect(res.headers["strict-transport-security"]).toBeDefined();
        expect(res.headers["content-security-policy"]).toBeDefined();
        expect(res.headers["x-powered-by"]).toBeUndefined();
    });

    it("SEC-20 : CORS n'autorise que l'origine du frontend", async () => {
        const evil = await request(app).get("/api/rooms").set("Origin", "https://site-malveillant.com");
        const front = await request(app).get("/api/rooms").set("Origin", "http://localhost:5173");

        expect(evil.headers["access-control-allow-origin"]).not.toBe("https://site-malveillant.com");
        expect(front.headers["access-control-allow-origin"]).toBe("http://localhost:5173");
        expect(front.headers["access-control-allow-credentials"]).toBe("true");
    });

    it("SEC-21 : un corps de requête trop volumineux (> 100 Ko) est refusé (413)", async () => {
        const res = await request(app)
            .post("/api/auth/register")
            .send({ ...userData(), username: "a".repeat(200_000) });

        expect(res.status).toBe(413);
    });

    // ANOMALIE : aucun gestionnaire d'erreurs global. Un JSON mal formé renvoie la page
    // d'erreur HTML d'Express avec la pile d'appels et les chemins du serveur.
    it.fails("SEC-22 [ANOMALIE] : un JSON mal formé renvoie une erreur JSON sans détails internes", async () => {
        const res = await request(app)
            .post("/api/auth/login")
            .set("Content-Type", "application/json")
            .send('{"email": ');

        expect(res.status).toBe(400);
        expect(res.headers["content-type"]).toMatch(/application\/json/);
        expect(res.text).not.toMatch(/node_modules|at JSON\.parse|SyntaxError/);
    });
});

describe("Sécurité — attaques par force brute", () => {
    // ANOMALIE : express-rate-limit est installé mais jamais branché.
    it.fails("SEC-23 [ANOMALIE] : la connexion est limitée après de nombreux échecs (429)", async () => {
        const statuses: number[] = [];
        for (let i = 0; i < 30; i++) {
            const res = await request(app)
                .post("/api/auth/login")
                .send({ email: "cible@test.com", password: `Essai${i}abc` });
            statuses.push(res.status);
        }

        expect(statuses).toContain(429);
    });

    // ANOMALIE : pour un e-mail inconnu, la réponse est immédiate ; pour un e-mail connu,
    // bcrypt prend ~200 ms. Mesurer le temps de réponse révèle donc quels e-mails sont inscrits.
    it.fails("SEC-24 [ANOMALIE] : le temps de réponse ne révèle pas si un e-mail est inscrit", async () => {
        const { data } = await createLoggedAgent();
        const time = async (email: string) => {
            const t = performance.now();
            await request(app).post("/api/auth/login").send({ email, password: "Password999" });
            return performance.now() - t;
        };

        const known: number[] = [];
        const unknown: number[] = [];
        for (let i = 0; i < 5; i++) {
            known.push(await time(data.email));
            unknown.push(await time(`absent${i}@test.com`));
        }

        expect(Math.abs(median(known) - median(unknown))).toBeLessThan(50);
    });
});
