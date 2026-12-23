import { describe, expect, it } from "vitest";
import { GET as getDemoUsers } from "./demo-users/route";
import { POST as postLogin } from "./login/route";
import { POST as postLogout } from "./logout/route";
import { POST as postConsent } from "./consent/route";
import { GET as getDashboard } from "./dashboard/route";
import { POST as postSimulate } from "./simulate/route";
import { PUT as putAction } from "./actions/[id]/route";
import { DELETE as deleteMyData } from "./me/data/route";
import { SESSION_COOKIE } from "@/lib/session";

function cookieHeaderFrom(response: Response): string {
  const setCookies = response.headers.getSetCookie();
  return setCookies
    .map((entry) => entry.split(";")[0])
    .filter((pair) => {
      const val = pair.split("=")[1] ?? "";
      return val.length > 0;
    })
    .join("; ");
}

function makeRequest(url: string, init: RequestInit = {}, cookie = ""): Request {
  const headers = new Headers(init.headers);
  if (cookie) headers.set("cookie", cookie);
  return new Request(url, { ...init, headers });
}

describe("Next.js API route handlers", () => {
  it("lists the three demo profiles without auth", async () => {
    const res = await getDemoUsers();
    expect(res.status).toBe(200);
    const body = (await res.json()) as Array<{ id: number; name: string; description: string }>;
    expect(body).toHaveLength(3);
    expect(body.map((u) => u.id)).toEqual([1, 2, 3]);
    for (const user of body) {
      expect(Object.keys(user).sort()).toEqual(["description", "id", "name"]);
    }
  });

  it("blocks protected routes without a session cookie", async () => {
    expect((await getDashboard(makeRequest("http://localhost/api/dashboard"))).status).toBe(401);
    expect(
      (await postSimulate(makeRequest("http://localhost/api/simulate", { method: "POST", body: "{}" })))
        .status,
    ).toBe(401);
    expect(
      (await putAction(
        makeRequest("http://localhost/api/actions/pay-down", {
          method: "PUT",
          body: JSON.stringify({ done: true }),
        }),
        { params: Promise.resolve({ id: "pay-down" }) },
      )).status,
    ).toBe(401);
  });

  it("rejects tampered cookies with 401", async () => {
    const res = await getDashboard(
      makeRequest("http://localhost/api/dashboard", {}, `${SESSION_COOKIE}=tampered.value`),
    );
    expect(res.status).toBe(401);
  });

  it("blocks dashboard, simulate, and actions until consent is accepted", async () => {
    const loginRes = await postLogin(
      makeRequest("http://localhost/api/login", {
        method: "POST",
        body: JSON.stringify({ userId: 1 }),
      }),
    );
    expect(loginRes.status).toBe(200);
    const cookie = cookieHeaderFrom(loginRes);
    expect(cookie).toContain(`${SESSION_COOKIE}=`);

    const dash = await getDashboard(makeRequest("http://localhost/api/dashboard", {}, cookie));
    expect(dash.status).toBe(403);
    expect(await dash.json()).toEqual({
      error: { code: "CONSENT_REQUIRED", message: expect.any(String) },
    });

    const sim = await postSimulate(
      makeRequest("http://localhost/api/simulate", { method: "POST", body: "{}" }, cookie),
    );
    expect(sim.status).toBe(403);
  });

  it("completes full login -> consent -> dashboard -> simulate -> action -> delete flow", async () => {
    const loginRes = await postLogin(
      makeRequest("http://localhost/api/login", {
        method: "POST",
        body: JSON.stringify({ userId: 1 }),
      }),
    );
    let cookie = cookieHeaderFrom(loginRes);

    const consentRes = await postConsent(
      makeRequest("http://localhost/api/consent", { method: "POST" }, cookie),
    );
    expect(consentRes.status).toBe(200);
    cookie = cookieHeaderFrom(consentRes);

    const dashRes = await getDashboard(makeRequest("http://localhost/api/dashboard", {}, cookie));
    expect(dashRes.status).toBe(200);
    const dash = (await dashRes.json()) as { score: number; band: string; actions: Array<{ id: string; done: boolean }> };
    expect(dash.score).toBe(672);
    expect(dash.band).toBe("Fair");
    expect(dash.actions.every((a) => !a.done)).toBe(true);

    const simRes = await postSimulate(
      makeRequest(
        "http://localhost/api/simulate",
        { method: "POST", body: JSON.stringify({ cardBalance: 30_000 }) },
        cookie,
      ),
    );
    expect(simRes.status).toBe(200);
    expect(await simRes.json()).toEqual({ score: 771, delta: 99 });

    const badSim = await postSimulate(
      makeRequest(
        "http://localhost/api/simulate",
        { method: "POST", body: JSON.stringify({ cardBalance: 200_000 }) },
        cookie,
      ),
    );
    expect(badSim.status).toBe(400);

    const actionRes = await putAction(
      makeRequest(
        "http://localhost/api/actions/pay-down",
        { method: "PUT", body: JSON.stringify({ done: true }) },
        cookie,
      ),
      { params: Promise.resolve({ id: "pay-down" }) },
    );
    expect(actionRes.status).toBe(200);
    cookie = cookieHeaderFrom(actionRes);

    const dashAfterRes = await getDashboard(makeRequest("http://localhost/api/dashboard", {}, cookie));
    const dashAfter = (await dashAfterRes.json()) as { actions: Array<{ id: string; done: boolean }> };
    expect(dashAfter.actions.find((a) => a.id === "pay-down")?.done).toBe(true);

    const deleteRes = await deleteMyData(
      makeRequest("http://localhost/api/me/data", { method: "DELETE" }, cookie),
    );
    expect(deleteRes.status).toBe(204);
    expect(cookieHeaderFrom(deleteRes)).toBe("");
  });

  it("clears cookies on logout", async () => {
    const loginRes = await postLogin(
      makeRequest("http://localhost/api/login", {
        method: "POST",
        body: JSON.stringify({ userId: 3 }),
      }),
    );
    const cookie = cookieHeaderFrom(loginRes);
    const logoutRes = await postLogout(
      makeRequest("http://localhost/api/logout", { method: "POST" }, cookie),
    );
    expect(logoutRes.status).toBe(200);
    expect(cookieHeaderFrom(logoutRes)).toBe("");
  });
});
