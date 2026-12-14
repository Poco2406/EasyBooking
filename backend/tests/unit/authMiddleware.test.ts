import { describe, it, expect, vi, beforeEach, afterEach, type Mock } from "vitest";
import type { NextFunction } from "express";
import jwt from "jsonwebtoken";

import { authenticate } from "../../src/middlewares/authMiddleware";
import { mockReq, mockRes } from "../helpers/http";

const SECRET = process.env.JWT_SECRET as string;

describe("Unitaire — middleware authenticate", () => {
    let next: Mock<() => void> & NextFunction;

    beforeEach(() => {
        next = vi.fn() as Mock<() => void> & NextFunction;
    });

    afterEach(() => {
        process.env.JWT_SECRET = SECRET;
    });

    it("UT-MW-01 : refuse (401) une requête sans cookie de session", () => {
        const res = mockRes();
        authenticate(mockReq(), res, next);

        expect(res.status).toHaveBeenCalledWith(401);
        expect(next).not.toHaveBeenCalled();
    });

    it("UT-MW-02 : accepte un token valide et expose userId dans res.locals", () => {
        const token = jwt.sign({ userId: "abc123" }, SECRET);
        const res = mockRes();

        authenticate(mockReq({ cookies: { token } }), res, next);

        expect(next).toHaveBeenCalledOnce();
        expect(res.locals.userId).toBe("abc123");
        expect(res.status).not.toHaveBeenCalled();
    });

    it("UT-MW-03 : refuse un token signé avec une autre clé", () => {
        const token = jwt.sign({ userId: "abc123" }, "mauvaise-cle");
        const res = mockRes();

        authenticate(mockReq({ cookies: { token } }), res, next);

        expect(res.status).toHaveBeenCalledWith(401);
        expect(next).not.toHaveBeenCalled();
    });

    it("UT-MW-04 : refuse un token expiré", () => {
        const token = jwt.sign(
            { userId: "abc123", exp: Math.floor(Date.now() / 1000) - 60 },
            SECRET
        );
        const res = mockRes();

        authenticate(mockReq({ cookies: { token } }), res, next);

        expect(res.status).toHaveBeenCalledWith(401);
        expect(res.json).toHaveBeenCalledWith(
            expect.objectContaining({ message: expect.stringContaining("expirée") })
        );
    });

    it("UT-MW-05 : refuse un token dont le contenu n'a pas de userId", () => {
        const token = jwt.sign({ role: "admin" }, SECRET);
        const res = mockRes();

        authenticate(mockReq({ cookies: { token } }), res, next);

        expect(res.status).toHaveBeenCalledWith(401);
        expect(next).not.toHaveBeenCalled();
    });

    it("UT-MW-06 : refuse un token dont le userId n'est pas une chaîne", () => {
        const token = jwt.sign({ userId: { $ne: null } }, SECRET);
        const res = mockRes();

        authenticate(mockReq({ cookies: { token } }), res, next);

        expect(res.status).toHaveBeenCalledWith(401);
    });

    it("UT-MW-07 : refuse un token dont le contenu est une simple chaîne", () => {
        const token = jwt.sign("juste-une-chaine", SECRET);
        const res = mockRes();

        authenticate(mockReq({ cookies: { token } }), res, next);

        expect(res.status).toHaveBeenCalledWith(401);
    });

    it("UT-MW-08 : refuse une chaîne qui n'est pas un JWT", () => {
        const res = mockRes();

        authenticate(mockReq({ cookies: { token: "pas.un.jwt" } }), res, next);

        expect(res.status).toHaveBeenCalledWith(401);
    });

    it("UT-MW-09 : renvoie 500 si JWT_SECRET n'est pas configuré", () => {
        const token = jwt.sign({ userId: "abc123" }, SECRET);
        delete process.env.JWT_SECRET;
        const res = mockRes();

        authenticate(mockReq({ cookies: { token } }), res, next);

        expect(res.status).toHaveBeenCalledWith(500);
        expect(next).not.toHaveBeenCalled();
    });
});
