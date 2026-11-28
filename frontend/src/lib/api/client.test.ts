import { afterEach, describe, expect, it, vi } from 'vitest';
import { api, setAccessToken, setRefreshHandler } from '@/lib/api/client';
import { ApiError } from '@/lib/api/types';

const jsonResponse = (body: unknown, status = 200) =>
  ({
    ok: status >= 200 && status < 300,
    status,
    text: async () => JSON.stringify(body),
  }) as Response;

afterEach(() => {
  setRefreshHandler(null);
  setAccessToken(null);
  vi.unstubAllGlobals();
});

describe('api client', () => {
  it('unwraps successful response envelopes', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(jsonResponse({ success: true, data: { id: 'item-1' } }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(api.get<{ id: string }>('/items')).resolves.toEqual({ id: 'item-1' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('refreshes and retries once on a 401 response', async () => {
    const refreshHandler = vi.fn().mockResolvedValue(true);
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse({ statusCode: 401, code: 'UNAUTHORIZED', message: 'Expired' }, 401),
      )
      .mockResolvedValueOnce(jsonResponse({ success: true, data: { ok: true } }));
    vi.stubGlobal('fetch', fetchMock);
    setRefreshHandler(refreshHandler);

    await expect(api.get<{ ok: boolean }>('/protected')).resolves.toEqual({ ok: true });
    expect(refreshHandler).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('shares one refresh across concurrent 401 responses', async () => {
    const resolvers: Array<(value: boolean) => void> = [];
    const refreshHandler = vi.fn(
      () =>
        new Promise<boolean>((resolve) => {
          resolvers.push(resolve);
        }),
    );
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        jsonResponse({ statusCode: 401, code: 'UNAUTHORIZED', message: 'Expired' }, 401),
      );
    vi.stubGlobal('fetch', fetchMock);
    setRefreshHandler(refreshHandler);

    const first = api.get('/protected-1');
    const second = api.get('/protected-2');
    await vi.waitFor(() => expect(refreshHandler).toHaveBeenCalled());
    resolvers[0](true);

    await expect(first).rejects.toBeInstanceOf(ApiError);
    await expect(second).rejects.toBeInstanceOf(ApiError);
    expect(refreshHandler).toHaveBeenCalledTimes(1);
  });

  it('throws ApiError when refresh fails', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        jsonResponse({ statusCode: 401, code: 'UNAUTHORIZED', message: 'Expired' }, 401),
      );
    vi.stubGlobal('fetch', fetchMock);
    setRefreshHandler(vi.fn().mockResolvedValue(false));

    await expect(api.get('/protected')).rejects.toBeInstanceOf(ApiError);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
