import { describe, it, expect, vi, beforeEach } from "vitest";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";

// La base de données est remplacée par des fonctions simulées :
// on teste uniquement la logique du contrôleur.
vi.mock("../../src/models/User", () => ({
    default: {
        findOne: vi.fn(),
        findById: vi.fn(),
        create: vi.fn()
    }
}));

import User from "../../src/models/User";
import { register, login, logout, getMe } from "../../src/controllers/authController";
import { mockReq, mockRes } from "../helpers/http";

const UserMock = vi.mocked(User);
const valid = { username: "alice", email: "Alice@Test.com", password: "Password123" };

beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("Unitaire — register", () => {
    it("UT-AUTH-01 : refuse (400) si un champ est manquant", async () => {
        const res = mockRes();
        await register(mockReq({ body: { email: valid.email, password: valid.password } }), res);

        expect(res.status).toHaveBeenCalledWith(400);
        expect(UserMock.create).not.toHaveBeenCalled();
    });

    it("UT-AUTH-02 : refuse un nom d'utilisateur de moins de 2 caractères", async () => {
        const res = mockRes();
        await register(mockReq({ body: { ...valid, username: " a " } }), res);

        expect(res.status).toHaveBeenCalledWith(400);
    });

    it("UT-AUTH-03 : refuse un nom d'utilisateur de plus de 50 caractères", async () => {
        const res = mockRes();
        await register(mockReq({ body: { ...valid, username: "a".repeat(51) } }), res);

        expect(res.status).toHaveBeenCalledWith(400);
    });

    it.each([
        "sans-arobase.com",
        "alice@",
        "@test.com",
        "alice@test",
        "alice test@test.com"
    ])("UT-AUTH-04 : refuse l'adresse e-mail invalide « %s »", async email => {
        const res = mockRes();
        await register(mockReq({ body: { ...valid, email } }), res);

        expect(res.status).toHaveBeenCalledWith(400);
        expect(res.json).toHaveBeenCalledWith(
            expect.objectContaining({ message: "Adresse e-mail invalide." })
        );
    });

    it.each([
        ["trop court", "Pass12"],
        ["sans majuscule", "password123"],
        ["sans minuscule", "PASSWORD123"],
        ["sans chiffre", "PasswordABC"]
    ])("UT-AUTH-05 : refuse un mot de passe faible (%s)", async (_label, password) => {
        const res = mockRes();
        await register(mockReq({ body: { ...valid, password } }), res);

        expect(res.status).toHaveBeenCalledWith(400);
        expect(UserMock.findOne).not.toHaveBeenCalled();
    });

    it("UT-AUTH-06 : refuse (409) une adresse e-mail déjà utilisée", async () => {
        UserMock.findOne.mockResolvedValue({ _id: "existing" } as never);
        const res = mockRes();

        await register(mockReq({ body: valid }), res);

        expect(UserMock.findOne).toHaveBeenCalledWith({ email: "alice@test.com" });
        expect(res.status).toHaveBeenCalledWith(409);
        expect(UserMock.create).not.toHaveBeenCalled();
    });

    it("UT-AUTH-07 : crée le compte (201), normalise l'e-mail et hache le mot de passe", async () => {
        UserMock.findOne.mockResolvedValue(null as never);
        UserMock.create.mockImplementation((async (doc: Record<string, unknown>) => ({
            _id: { toString: () => "u1" },
            ...doc
        })) as never);
        const res = mockRes();

        await register(mockReq({ body: { ...valid, username: "  alice  " } }), res);

        const created = UserMock.create.mock.calls[0][0] as unknown as Record<string, string>;
        expect(created.username).toBe("alice");
        expect(created.email).toBe("alice@test.com");
        expect(created.passwordHash).not.toBe(valid.password);
        expect(await bcrypt.compare(valid.password, created.passwordHash)).toBe(true);

        expect(res.status).toHaveBeenCalledWith(201);
        expect(res.cookie).toHaveBeenCalledWith(
            "token",
            expect.any(String),
            expect.objectContaining({ httpOnly: true, sameSite: "lax", maxAge: 60 * 60 * 1000 })
        );
    });

    it("UT-AUTH-08 : renvoie 500 si la base de données échoue", async () => {
        UserMock.findOne.mockRejectedValue(new Error("DB down") as never);
        const res = mockRes();

        await register(mockReq({ body: valid }), res);

        expect(res.status).toHaveBeenCalledWith(500);
    });
});

describe("Unitaire — login", () => {
    const mockFindOneSelect = (user: unknown) =>
        UserMock.findOne.mockReturnValue({ select: vi.fn().mockResolvedValue(user) } as never);

    it("UT-AUTH-09 : refuse (400) si l'e-mail ou le mot de passe est vide", async () => {
        const res = mockRes();
        await login(mockReq({ body: { email: "   ", password: "" } }), res);

        expect(res.status).toHaveBeenCalledWith(400);
    });

    it("UT-AUTH-10 : refuse (401) un e-mail inconnu", async () => {
        mockFindOneSelect(null);
        const res = mockRes();

        await login(mockReq({ body: { email: "x@test.com", password: "Password123" } }), res);

        expect(res.status).toHaveBeenCalledWith(401);
        expect(res.cookie).not.toHaveBeenCalled();
    });

    it("UT-AUTH-11 : refuse (401) un mauvais mot de passe", async () => {
        const passwordHash = await bcrypt.hash("Password123", 4);
        mockFindOneSelect({ _id: "u1", passwordHash });
        const res = mockRes();

        await login(mockReq({ body: { email: "a@test.com", password: "Mauvais123" } }), res);

        expect(res.status).toHaveBeenCalledWith(401);
        expect(res.cookie).not.toHaveBeenCalled();
    });

    it("UT-AUTH-12 : connecte (200) et pose un cookie contenant un JWT valide", async () => {
        const passwordHash = await bcrypt.hash("Password123", 4);
        mockFindOneSelect({
            _id: { toString: () => "u42" },
            username: "alice",
            email: "a@test.com",
            passwordHash
        });
        const res = mockRes();

        await login(mockReq({ body: { email: " A@Test.com ", password: "Password123" } }), res);

        expect(UserMock.findOne).toHaveBeenCalledWith({ email: "a@test.com" });
        expect(res.status).toHaveBeenCalledWith(200);

        const token = res.cookie.mock.calls[0][1] as string;
        const payload = jwt.verify(token, process.env.JWT_SECRET as string) as jwt.JwtPayload;
        expect(payload.userId).toBe("u42");

        const body = res.json.mock.calls[0][0];
        expect(JSON.stringify(body)).not.toContain("passwordHash");
    });
});

describe("Unitaire — logout et getMe", () => {
    it("UT-AUTH-13 : logout efface le cookie de session", () => {
        const res = mockRes();
        logout(mockReq(), res);

        expect(res.clearCookie).toHaveBeenCalledWith("token", expect.objectContaining({ httpOnly: true }));
        expect(res.status).toHaveBeenCalledWith(200);
    });

    it("UT-AUTH-14 : getMe renvoie 404 si l'utilisateur n'existe plus", async () => {
        UserMock.findById.mockResolvedValue(null as never);
        const res = mockRes();
        res.locals.userId = "u1";

        await getMe(mockReq(), res);

        expect(res.status).toHaveBeenCalledWith(404);
    });

    it("UT-AUTH-15 : getMe renvoie le profil sans données sensibles", async () => {
        UserMock.findById.mockResolvedValue({ _id: "u1", username: "alice", email: "a@test.com" } as never);
        const res = mockRes();
        res.locals.userId = "u1";

        await getMe(mockReq(), res);

        expect(UserMock.findById).toHaveBeenCalledWith("u1");
        expect(res.json).toHaveBeenCalledWith({
            success: true,
            data: { id: "u1", username: "alice", email: "a@test.com" }
        });
    });
});
