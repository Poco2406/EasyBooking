import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach } from "vitest";
import request from "supertest";
import { Types } from "mongoose";

import app from "../../src/app";
import Booking from "../../src/models/Booking";
import { IRoom } from "../../src/models/Room";
import { connectTestDb, clearTestDb, closeTestDb } from "../helpers/db";
import { seedRooms, at, ACTIVE_ROOMS_COUNT } from "../helpers/fixtures";

let rooms: Record<string, IRoom>;

beforeAll(connectTestDb);
beforeEach(async () => {
    rooms = await seedRooms();
});
afterEach(clearTestDb);
afterAll(closeTestDb);

const available = (query: Record<string, string | string[]>) =>
    request(app).get("/api/rooms/available").query(query);

const numbers = (res: request.Response) =>
    (res.body.data as { roomNumber: string }[]).map(r => r.roomNumber).sort();

const window = { startTime: at(1, 10), endTime: at(1, 12) };

describe("Intégration — liste des chambres", () => {
    it("IT-ROOM-01 : GET /api/rooms renvoie uniquement les chambres actives", async () => {
        const res = await request(app).get("/api/rooms");

        expect(res.status).toBe(200);
        expect(res.body.count).toBe(ACTIVE_ROOMS_COUNT);
        expect(numbers(res)).not.toContain("999");
    });

    it("IT-ROOM-02 : chaque chambre contient nom, capacité et équipements", async () => {
        const res = await request(app).get("/api/rooms");

        for (const room of res.body.data) {
            expect(room).toEqual(expect.objectContaining({
                name: expect.any(String),
                capacity: expect.any(Number),
                equipment: expect.any(Array)
            }));
        }
    });

    it("IT-ROOM-03 : GET /api/rooms/:id renvoie la chambre demandée", async () => {
        const res = await request(app).get(`/api/rooms/${rooms["201"]._id}`);

        expect(res.status).toBe(200);
        expect(res.body.data.name).toBe("Supérieure 201");
    });

    it("IT-ROOM-04 : GET /api/rooms/:id renvoie 400 pour un identifiant invalide", async () => {
        const res = await request(app).get("/api/rooms/abc");

        expect(res.status).toBe(400);
    });

    it("IT-ROOM-05 : GET /api/rooms/:id renvoie 404 pour une chambre inexistante ou inactive", async () => {
        const unknown = await request(app).get(`/api/rooms/${new Types.ObjectId()}`);
        const inactive = await request(app).get(`/api/rooms/${rooms["999"]._id}`);

        expect(unknown.status).toBe(404);
        expect(inactive.status).toBe(404);
    });
});

describe("Intégration — recherche de disponibilité et filtres", () => {
    it("IT-ROOM-06 : sans créneau, la recherche est refusée (400)", async () => {
        const res = await available({});

        expect(res.status).toBe(400);
    });

    it("IT-ROOM-07 : sans réservation, toutes les chambres actives sont disponibles", async () => {
        const res = await available(window);

        expect(res.status).toBe(200);
        expect(res.body.count).toBe(ACTIVE_ROOMS_COUNT);
    });

    it("IT-ROOM-08 : filtre par capacité minimale", async () => {
        const res = await available({ ...window, capacity: "4" });

        expect(numbers(res)).toEqual(["301", "401"]);
    });

    it("IT-ROOM-09 : filtre par un équipement", async () => {
        const res = await available({ ...window, equipment: "Mini-bar" });

        expect(numbers(res)).toEqual(["201", "401"]);
    });

    it("IT-ROOM-10 : filtre par plusieurs équipements (toutes doivent être présents)", async () => {
        const res = await available({ ...window, equipment: ["Wi-Fi", "Télévision", "Climatisation"] });

        expect(numbers(res)).toEqual(["301"]);
    });

    it("IT-ROOM-11 : refuse (400) une capacité invalide", async () => {
        for (const capacity of ["0", "-2", "abc", "2.5"]) {
            const res = await available({ ...window, capacity });
            expect(res.status, `capacity=${capacity}`).toBe(400);
        }
    });

    it("IT-ROOM-12 : une chambre réservée sur un créneau qui chevauche est exclue", async () => {
        await Booking.create({
            userId: new Types.ObjectId(),
            roomId: rooms["101"]._id,
            startTime: at(1, 11),
            endTime: at(1, 13)
        });

        const res = await available(window);

        expect(numbers(res)).not.toContain("101");
        expect(res.body.count).toBe(ACTIVE_ROOMS_COUNT - 1);
    });

    it("IT-ROOM-13 : une réservation annulée ne bloque pas la chambre", async () => {
        await Booking.create({
            userId: new Types.ObjectId(),
            roomId: rooms["101"]._id,
            startTime: at(1, 10),
            endTime: at(1, 12),
            status: "cancelled"
        });

        const res = await available(window);

        expect(numbers(res)).toContain("101");
    });

    it("IT-ROOM-14 : un créneau qui se termine pile au début de la recherche ne bloque pas", async () => {
        await Booking.create({
            userId: new Types.ObjectId(),
            roomId: rooms["101"]._id,
            startTime: at(1, 8),
            endTime: at(1, 10)
        });

        const res = await available(window);

        expect(numbers(res)).toContain("101");
    });
});
