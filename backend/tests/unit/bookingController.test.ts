import { describe, it, expect, vi, beforeEach } from "vitest";
import { Types } from "mongoose";

vi.mock("../../src/models/Booking", () => ({
    default: { findOne: vi.fn(), create: vi.fn(), find: vi.fn() }
}));
vi.mock("../../src/models/Room", () => ({
    default: { findOne: vi.fn() }
}));

import Booking from "../../src/models/Booking";
import Room from "../../src/models/Room";
import { createBooking, getMyBookings, cancelBooking } from "../../src/controllers/bookingController";
import { mockReq, mockRes } from "../helpers/http";

const BookingMock = vi.mocked(Booking);
const RoomMock = vi.mocked(Room);

const roomId = new Types.ObjectId().toString();
const body = {
    roomId,
    startTime: "2030-01-10T10:00:00.000Z",
    endTime: "2030-01-10T12:00:00.000Z"
};

const resWithUser = () => {
    const res = mockRes();
    res.locals.userId = "user-1";
    return res;
};

beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("Unitaire — createBooking", () => {
    it("UT-BOOK-01 : refuse (400) si un champ est manquant", async () => {
        const res = resWithUser();
        await createBooking(mockReq({ body: { roomId } }), res);

        expect(res.status).toHaveBeenCalledWith(400);
        expect(RoomMock.findOne).not.toHaveBeenCalled();
    });

    it("UT-BOOK-02 : refuse (400) un identifiant de chambre invalide", async () => {
        const res = resWithUser();
        await createBooking(mockReq({ body: { ...body, roomId: "123" } }), res);

        expect(res.status).toHaveBeenCalledWith(400);
        expect(res.json).toHaveBeenCalledWith(
            expect.objectContaining({ message: "Identifiant de chambre invalide." })
        );
    });

    it.each([
        ["date de début illisible", { startTime: "pas-une-date" }],
        ["fin égale au début", { endTime: body.startTime }],
        ["fin avant le début", { endTime: "2030-01-10T09:00:00.000Z" }]
    ])("UT-BOOK-03 : refuse (400) un créneau invalide (%s)", async (_label, override) => {
        const res = resWithUser();
        await createBooking(mockReq({ body: { ...body, ...override } }), res);

        expect(res.status).toHaveBeenCalledWith(400);
        expect(RoomMock.findOne).not.toHaveBeenCalled();
    });

    it("UT-BOOK-04 : refuse (404) une chambre inexistante ou inactive", async () => {
        RoomMock.findOne.mockResolvedValue(null as never);
        const res = resWithUser();

        await createBooking(mockReq({ body }), res);

        expect(RoomMock.findOne).toHaveBeenCalledWith({ _id: roomId, isActive: true });
        expect(res.status).toHaveBeenCalledWith(404);
    });

    it("UT-BOOK-05 : refuse (409) un créneau qui chevauche une réservation confirmée", async () => {
        RoomMock.findOne.mockResolvedValue({ _id: roomId } as never);
        BookingMock.findOne.mockResolvedValue({ _id: "b1" } as never);
        const res = resWithUser();

        await createBooking(mockReq({ body }), res);

        // La requête de chevauchement doit être : début existant < fin demandée ET fin existante > début demandé
        expect(BookingMock.findOne).toHaveBeenCalledWith({
            roomId,
            status: "confirmed",
            startTime: { $lt: new Date(body.endTime) },
            endTime: { $gt: new Date(body.startTime) }
        });
        expect(res.status).toHaveBeenCalledWith(409);
        expect(BookingMock.create).not.toHaveBeenCalled();
    });

    it("UT-BOOK-06 : crée la réservation (201) pour l'utilisateur connecté", async () => {
        RoomMock.findOne.mockResolvedValue({ _id: roomId } as never);
        BookingMock.findOne.mockResolvedValue(null as never);
        const created = { populate: vi.fn().mockResolvedValue(undefined) };
        BookingMock.create.mockResolvedValue(created as never);
        const res = resWithUser();

        await createBooking(mockReq({ body }), res);

        expect(BookingMock.create).toHaveBeenCalledWith({
            userId: "user-1",
            roomId,
            startTime: new Date(body.startTime),
            endTime: new Date(body.endTime),
            status: "confirmed"
        });
        expect(res.status).toHaveBeenCalledWith(201);
    });
});

describe("Unitaire — getMyBookings", () => {
    it("UT-BOOK-07 : filtre sur l'utilisateur connecté et trie du plus récent au plus ancien", async () => {
        const sort = vi.fn().mockResolvedValue([{ _id: "b1" }, { _id: "b2" }]);
        const populate = vi.fn().mockReturnValue({ sort });
        BookingMock.find.mockReturnValue({ populate } as never);
        const res = resWithUser();

        await getMyBookings(mockReq(), res);

        expect(BookingMock.find).toHaveBeenCalledWith({ userId: "user-1" });
        expect(sort).toHaveBeenCalledWith({ startTime: -1 });
        expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ count: 2 }));
    });
});

describe("Unitaire — cancelBooking", () => {
    it("UT-BOOK-08 : refuse (400) un identifiant de réservation invalide", async () => {
        const res = resWithUser();
        await cancelBooking(mockReq({ params: { id: "xyz" } }), res);

        expect(res.status).toHaveBeenCalledWith(400);
    });

    it("UT-BOOK-09 : ne cherche que parmi les réservations de l'utilisateur (404 sinon)", async () => {
        const id = new Types.ObjectId().toString();
        BookingMock.findOne.mockResolvedValue(null as never);
        const res = resWithUser();

        await cancelBooking(mockReq({ params: { id } }), res);

        expect(BookingMock.findOne).toHaveBeenCalledWith({ _id: id, userId: "user-1" });
        expect(res.status).toHaveBeenCalledWith(404);
    });

    it("UT-BOOK-10 : refuse (409) d'annuler une réservation déjà annulée", async () => {
        const save = vi.fn();
        BookingMock.findOne.mockResolvedValue({ status: "cancelled", save } as never);
        const res = resWithUser();

        await cancelBooking(mockReq({ params: { id: new Types.ObjectId().toString() } }), res);

        expect(res.status).toHaveBeenCalledWith(409);
        expect(save).not.toHaveBeenCalled();
    });

    it("UT-BOOK-11 : passe le statut à « cancelled » et sauvegarde", async () => {
        const booking = { status: "confirmed", save: vi.fn() };
        BookingMock.findOne.mockResolvedValue(booking as never);
        const res = resWithUser();

        await cancelBooking(mockReq({ params: { id: new Types.ObjectId().toString() } }), res);

        expect(booking.status).toBe("cancelled");
        expect(booking.save).toHaveBeenCalledOnce();
        expect(res.status).toHaveBeenCalledWith(200);
    });
});
