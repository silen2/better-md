import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const mockCheck = vi.fn();
const mockIsDesktop = vi.fn(() => true);

vi.mock("../lib/desktop", () => ({
  UPDATE_CHECK_TIMEOUT_MS: 50,
  UPDATE_DOWNLOAD_TIMEOUT_MS: 1000,
  isDesktopRuntime: () => mockIsDesktop(),
  checkForDesktopUpdate: (proxy?: string) => mockCheck(proxy),
}));

import { useUpdater } from "./useUpdater";

const t = (key: string, values?: Record<string, string | number>) =>
  values
    ? Object.entries(values).reduce((acc, [k, v]) => acc.replaceAll(`{${k}}`, String(v)), key)
    : key;

afterEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
});

describe("useUpdater", () => {
  it("resolves to available or current and supports canceling a hung check", async () => {
    const onError = vi.fn();
    const { result } = renderHook(() => useUpdater(t, onError));

    mockCheck.mockResolvedValueOnce(null);
    await act(async () => {
      await result.current.checkForUpdates();
    });
    expect(result.current.status).toBe("current");

    // Simulate a stalled network check that never settles and cancel it
    mockCheck.mockReturnValueOnce(new Promise(() => {}));
    act(() => {
      void result.current.checkForUpdates();
    });
    expect(result.current.status).toBe("checking");

    act(() => {
      result.current.cancelCheck();
    });
    expect(result.current.status).toBe("idle");
  });

  it("times out cleanly instead of hanging forever on checking", async () => {
    vi.useFakeTimers();
    const onError = vi.fn();
    mockCheck.mockReturnValueOnce(new Promise(() => {}));

    const { result } = renderHook(() => useUpdater(t, onError));
    act(() => {
      void result.current.checkForUpdates();
    });
    expect(result.current.status).toBe("checking");

    await act(async () => {
      await vi.advanceTimersByTimeAsync(3100);
    });

    expect(result.current.status).toBe("error");
    expect(result.current.errorDetail).toContain("请求超时");
    expect(onError).toHaveBeenCalledOnce();
  });

  it("forwards custom proxy and translates reqwest transport failures cleanly", async () => {
    window.localStorage.clear();
    const onError = vi.fn();
    mockCheck.mockRejectedValueOnce(new Error("error sending request for url (https://github.com/...)"));

    const { result } = renderHook(() => useUpdater(t, onError));
    act(() => {
      result.current.setProxy("http://127.0.0.1:7890");
    });

    await act(async () => {
      await result.current.checkForUpdates();
    });

    expect(mockCheck).toHaveBeenCalledWith("http://127.0.0.1:7890");
    expect(result.current.status).toBe("error");
    expect(result.current.errorDetail).toContain("无法连接 GitHub 更新服务器");
  });
});
