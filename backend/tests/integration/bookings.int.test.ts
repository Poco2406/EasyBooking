import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach } from "vitest";
import request from "supertest";

import app from "../../src/app";
import Booking from "../../src/models/Booking";
import { IRoom } from "../../src/models/Room";
import { connectTestDb, clearTestDb, closeTestDb } from "../helpers/db";
import { seedRooms, createLoggedAgent, slot, at } from "../helpers/fixtures";

let rooms: Record<string, IRoom>;
let room101: string;

beforeAll(connectTestDb);
beforeEach(async () => {
    rooms = await seedRooms();
    room101 = rooms["101"]._id.toString();
});
afterEach(clearTestDb);
afterAll(closeTestDb);

describe("Intégration — création de réservation (POST /api/bookings)", () => {
    it("IT-BOOK-01 : refuse (401) la réservation sans être connecté", async () => {
        const res = await request(app).post("/api/bookings").send(slot(room101));

        expect(res.status).toBe(401);
        expect(await Booking.countDocuments()).toBe(0);
    });

    it("IT-BOOK-02 : crée la réservation (201) avec les détails de la chambre", async () => {
        const { agent, user } = await createLoggedAgent();

        const res = await agent.post("/api/bookings").send(slot(room101));

        expect(res.status).toBe(201);
        expect(res.body.data).toMatchObject({
            userId: user.id,
            status: "confirmed",
            roomId: { roomNumber: "101", name: "Standard 101" }
        });
        expect(await Booking.countDocuments()).toBe(1);
    });

    it("IT-BOOK-03 : refuse (409) un créneau identique déjà réservé", async () => {
        const a = await createLoggedAgent();
        const b = await createLoggedAgent();
        await a.agent.post("/api/bookings").send(slot(room101, 10, 12));

        const res = await b.agent.post("/api/bookings").send(slot(room101, 10, 12));

        expect(res.status).toBe(409);
        expect(res.body.message).toBe("Cette chambre est déjà réservée sur ce créneau.");
    });

    it.each([
        ["commence avant et finit pendant", 9, 11],
        ["commence pendant et finit après", 11, 13],
        ["est inclus dans le créneau existant", 10, 11],
        ["englobe le créneau existant", 8, 14]
    ])("IT-BOOK-04 : refuse (409) un créneau qui %s", async (_label, from, to) => {
        const { agent } = await createLoggedAgent();
        await agent.post("/api/bookings").send(slot(room101, 10, 12));

        const res = await agent.post("/api/bookings").send(slot(room101, from, to));

        expect(res.status).toBe(409);
    });

    it("IT-BOOK-05 : accepte deux créneaux qui se touchent (10h-12h puis 12h-14h)", async () => {
        const { agent } = await createLoggedAgent();
        await agent.post("/api/bookings").send(slot(room101, 10, 12));

        const res = await agent.post("/api/bookings").send(slot(room101, 12, 14));

        expect(res.status).toBe(201);
    });

    it("IT-BOOK-06 : accepte le même créneau dans une autre chambre", async () => {
        const { agent } = await createLoggedAgent();
        await agent.post("/api/bookings").send(slot(room101));

        const res = await agent.post("/api/bookings").send(slot(rooms["102"]._id.toString()));

        expect(res.status).toBe(201);
    });

    it("IT-BOOK-07 : refuse (404) de réserver une chambre inactive", async () => {
        const { agent } = await createLoggedAgent();

        const res = await agent.post("/api/bookings").send(slot(rooms["999"]._id.toString()));

        expect(res.status).toBe(404);
    });

    it("IT-BOOK-08 : après réservation, la chambre n'apparaît plus comme disponible", async () => {
        const { agent } = await createLoggedAgent();
        const s = slot(room101);
        await agent.post("/api/bookings").send(s);

        const res = await request(app)
            .get("/api/rooms/available")
            .query({ startTime: s.startTime, endTime: s.endTime });

        const ids = res.body.data.map((r: { _id: string }) => r._id);
        expect(ids).not.toContain(room101);
    });

    // ANOMALIE CONNUE (voir rapport) : l'API accepte une réservation dans le passé.
    // `it.fails` = le test est marqué comme "échec attendu". Quand le bug sera corrigé,
    // ce test deviendra rouge : il suffira alors de remplacer `it.fails` par `it`.
    it.fails("IT-BOOK-09 [ANOMALIE] : refuse une réservation dont la date est passée", async () => {
        const { agent } = await createLoggedAgent();

        const res = await agent.post("/api/bookings").send({
            roomId: room101,
            startTime: at(-3, 10),
            endTime: at(-3, 12)
        });

        expect(res.status).toBe(400);
    });
});

describe("Intégration — historique et annulation", () => {
    it("IT-BOOK-10 : GET /my-bookings renvoie uniquement mes réservations, triées de la plus récente à la plus ancienne", async () => {
        const me = await createLoggedAgent();
        const other = await createLoggedAgent();
        await me.agent.post("/api/bookings").send(slot(room101, 10, 12, 1));
        await me.agent.post("/api/bookings").send(slot(room101, 10, 12, 5));
        await other.agent.post("/api/bookings").send(slot(room101, 14, 16, 1));

        const res = await me.agent.get("/api/bookings/my-bookings");

        expect(res.status).toBe(200);
        expect(res.body.count).toBe(2);
        const starts = res.body.data.map((b: { startTime: string }) => b.startTime);
        expect(starts).toEqual([at(5, 10), at(1, 10)]);
        for (const b of res.body.data) {
            expect(b.userId).toBe(me.user.id);
            expect(b.roomId.name).toBe("Standard 101");
        }
    });

    it("IT-BOOK-11 : GET /my-bookings renvoie une liste vide pour un nouvel utilisateur", async () => {
        const { agent } = await createLoggedAgent();

        const res = await agent.get("/api/bookings/my-bookings");

        expect(res.body).toEqual({ success: true, count: 0, data: [] });
    });

    it("IT-BOOK-12 : annuler une réservation libère le créneau", async () => {
        const { agent } = await createLoggedAgent();
        const created = await agent.post("/api/bookings").send(slot(room101));

        const cancel = await agent.patch(`/api/bookings/${created.body.data._id}/cancel`);
        expect(cancel.status).toBe(200);
        expect(cancel.body.data.status).toBe("cancelled");

        const again = await agent.post("/api/bookings").send(slot(room101));
        expect(again.status).toBe(201);
    });

    it("IT-BOOK-13 : une réservation annulée reste visible dans l'historique", async () => {
        const { agent } = await createLoggedAgent();
        const created = await agent.post("/api/bookings").send(slot(room101));
        await agent.patch(`/api/bookings/${created.body.data._id}/cancel`);

        const res = await agent.get("/api/bookings/my-bookings");

        expect(res.body.data).toHaveLength(1);
        expect(res.body.data[0].status).toBe("cancelled");
    });

    it("IT-BOOK-14 : annuler deux fois renvoie 409", async () => {
        const { agent } = await createLoggedAgent();
        const created = await agent.post("/api/bookings").send(slot(room101));
        const url = `/api/bookings/${created.body.data._id}/cancel`;

        await agent.patch(url);
        const res = await agent.patch(url);

        expect(res.status).toBe(409);
    });

    it("IT-BOOK-15 : parcours complet inscription → recherche → réservation → historique → annulation → déconnexion", async () => {
        const { agent } = await createLoggedAgent();
        const s = slot(room101, 15, 17, 2);

        const search = await agent.get("/api/rooms/available").query({ startTime: s.startTime, endTime: s.endTime, capacity: "2" });
        expect(search.status).toBe(200);
        const chosen = search.body.data[0]._id;

        const booked = await agent.post("/api/bookings").send({ ...s, roomId: chosen });
        expect(booked.status).toBe(201);

        const history = await agent.get("/api/bookings/my-bookings");
        expect(history.body.count).toBe(1);

        const cancel = await agent.patch(`/api/bookings/${booked.body.data._id}/cancel`);
        expect(cancel.status).toBe(200);

        await agent.post("/api/auth/logout");
        const after = await agent.get("/api/bookings/my-bookings");
        expect(after.status).toBe(401);
    });
});
