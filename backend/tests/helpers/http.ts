import { vi } from "vitest";
import type { Request, Response } from "express";

/** Faux objet Response Express pour les tests unitaires. */
export const mockRes = () => {
    const res = {
        locals: {} as Record<string, unknown>,
        status: vi.fn(),
        json: vi.fn(),
        cookie: vi.fn(),
        clearCookie: vi.fn()
    };
    res.status.mockReturnValue(res);
    res.json.mockReturnValue(res);
    res.cookie.mockReturnValue(res);
    res.clearCookie.mockReturnValue(res);
    return res as typeof res & Response;
};

/** Faux objet Request Express. */
export const mockReq = (parts: Partial<Request> = {}) =>
    ({ body: {}, params: {}, query: {}, cookies: {}, ...parts }) as Request;
