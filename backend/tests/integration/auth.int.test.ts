import { describe, it, expect, beforeAll, afterAll, afterEach } from "vitest";
import request from "supertest";
import bcrypt from "bcrypt";

import app from "../../src/app";
import User from "../../src/models/User";
import { connectTestDb, clearTestDb, closeTestDb } from "../helpers/db";
import { userData, createLoggedAgent, VALID_PASSWORD } from "../helpers/fixtures";

beforeAll(connectTestDb);
afterEach(clearTestDb);
afterAll(closeTestDb);

describe("Intégration — inscription (POST /api/auth/register)", () => {
    it("IT-AUTH-01 : crée le compte en base et renvoie 201 + cookie de session", async () => {
        const data = userData();
        const res = await request(app).post("/api/auth/register").send(data);

        expect(res.status).toBe(201);
        expect(res.body).toMatchObject({
            success: true,
            message: "Compte créé avec succès.",
            data: { username: data.username, email: data.email }
        });
        expect(res.headers["set-cookie"]?.[0]).toMatch(/^token=/);

        const inDb = await User.findOne({ email: data.email }).select("+passwordHash");
        expect(inDb).not.toBeNull();
        expect(await bcrypt.compare(VALID_PASSWORD, inDb!.passwordHash)).toBe(true);
    });

    it("IT-AUTH-02 : refuse (409) une adresse e-mail déjà inscrite, même avec une autre casse", async () => {
        await request(app).post("/api/auth/register").send(userData({ email: "dup@test.com" }));
        const res = await request(app).post("/api/auth/register").send(userData({ email: "DUP@Test.com" }));

        expect(res.status).toBe(409);
        expect(res.body.message).toBe("Cette adresse e-mail est déjà utilisée.");
        expect(await User.countDocuments()).toBe(1);
    });

    it("IT-AUTH-03 : refuse (400) un mot de passe trop faible et ne crée rien", async () => {
        const res = await request(app).post("/api/auth/register").send(userData({ password: "abc" }));

        expect(res.status).toBe(400);
        expect(await User.countDocuments()).toBe(0);
    });

    it("IT-AUTH-04 : refuse (400) un corps de requête vide", async () => {
        const res = await request(app).post("/api/auth/register").send({});

        expect(res.status).toBe(400);
        expect(res.body.success).toBe(false);
    });
});

describe("Intégration — connexion et session", () => {
    it("IT-AUTH-05 : un compte créé peut se connecter (200) et reçoit un cookie", async () => {
        const data = userData();
        await request(app).post("/api/auth/register").send(data);

        const res = await request(app)
            .post("/api/auth/login")
            .send({ email: data.email, password: data.password });

        expect(res.status).toBe(200);
        expect(res.body.data.email).toBe(data.email);
        expect(res.headers["set-cookie"]?.[0]).toMatch(/^token=/);
    });

    it("IT-AUTH-06 : refuse (401) un mauvais mot de passe", async () => {
        const data = userData();
        await request(app).post("/api/auth/register").send(data);

        const res = await request(app)
            .post("/api/auth/login")
            .send({ email: data.email, password: "Mauvais999" });

        expect(res.status).toBe(401);
        expect(res.headers["set-cookie"]).toBeUndefined();
    });

    it("IT-AUTH-07 : la session est maintenue entre les requêtes (GET /me)", async () => {
        const { agent, data } = await createLoggedAgent();

        const res = await agent.get("/api/auth/me");

        expect(res.status).toBe(200);
        expect(res.body.data).toMatchObject({ username: data.username, email: data.email });
    });

    it("IT-AUTH-08 : GET /me sans session renvoie 401", async () => {
        const res = await request(app).get("/api/auth/me");

        expect(res.status).toBe(401);
    });

    it("IT-AUTH-09 : après déconnexion, la session n'est plus valide", async () => {
        const { agent } = await createLoggedAgent();

        const out = await agent.post("/api/auth/logout");
        expect(out.status).toBe(200);
        expect(out.headers["set-cookie"]?.[0]).toMatch(/token=;.*Expires=Thu, 01 Jan 1970/);

        const me = await agent.get("/api/auth/me");
        expect(me.status).toBe(401);
    });

    it("IT-AUTH-10 : GET /me renvoie 404 si le compte a été supprimé entre-temps", async () => {
        const { agent, data } = await createLoggedAgent();
        await User.deleteOne({ email: data.email });

        const res = await agent.get("/api/auth/me");

        expect(res.status).toBe(404);
    });
});

describe("Intégration — routes générales", () => {
    it("IT-APP-01 : GET /api/health répond OK", async () => {
        const res = await request(app).get("/api/health");

        expect(res.status).toBe(200);
        expect(res.body).toEqual({ status: "OK", service: "EasyBooking API" });
    });
});
