import { EmailService } from './email.service';

describe('EmailService', () => {
  const fetchMock = jest.fn();
  let config: { get: jest.Mock };

  const message = {
    to: 'student@example.com',
    subject: 'Welcome',
    html: '<p>Welcome</p>',
  };

  beforeEach(() => {
    fetchMock.mockReset();
    global.fetch = fetchMock as unknown as typeof fetch;
  });

  function createService(values: Record<string, string | number>): EmailService {
    config = {
      get: jest.fn((key: string, _options?: unknown) => values[key] ?? ''),
    };
    return new EmailService(config as unknown as ConstructorParameters<typeof EmailService>[0]);
  }

  it('posts JSON with a bearer token when the API is configured', async () => {
    fetchMock.mockResolvedValue({ ok: true, status: 200 });
    const service = createService({
      EMAIL_API_URL: 'https://mail.example.com/send',
      EMAIL_API_TOKEN: 'secret-token',
      EMAIL_TIMEOUT_MS: 5000,
    });

    await service.send(message);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, options] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://mail.example.com/send');
    expect(options.method).toBe('POST');
    expect(options.headers).toMatchObject({ authorization: 'Bearer secret-token' });
    expect(JSON.parse(options.body as string)).toMatchObject({
      to: message.to,
      subject: message.subject,
      html: message.html,
    });
  });

  it('throws when the provider rejects the message', async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 503 });
    const service = createService({
      EMAIL_API_URL: 'https://mail.example.com/send',
      EMAIL_TIMEOUT_MS: 5000,
    });

    await expect(service.send(message)).rejects.toMatchObject({
      code: 'EMAIL_DELIVERY_FAILED',
    });
  });

  it('falls back to logging when no API URL is configured', async () => {
    const service = createService({ EMAIL_API_URL: '', EMAIL_TIMEOUT_MS: 5000 });

    await service.send(message);

    expect(fetchMock).not.toHaveBeenCalled();
  });
});
