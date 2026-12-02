import { inventoryId, inventoryRequest } from '@/services/inventory-transport';

const privateHeaders = {
  'Cache-Control': 'private, no-store',
  'X-Content-Type-Options': 'nosniff',
};

function failure(status: number) {
  return new Response(null, { status, headers: privateHeaders });
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!inventoryId(id)) return failure(400);
  const result = await inventoryRequest(`quotes/${id}/pdf`, {
    signal: AbortSignal.any([request.signal, AbortSignal.timeout(30_000)]),
  });
  if (result.status !== 'ok') {
    const codes = {
      'signed-out': 401,
      expired: 401,
      forbidden: 403,
      'not-found': 404,
      invalid: 400,
      conflict: 409,
      unavailable: 503,
      error: 502,
    };
    return failure(codes[result.status]);
  }

  const { response } = result;
  const type = response.headers.get('content-type');
  const disposition = response.headers.get('content-disposition');
  if (
    !response.body ||
    type !== 'application/pdf' ||
    !disposition ||
    !/^attachment; filename="[a-z0-9-]{1,100}\.pdf"$/.test(disposition)
  ) {
    await response.body?.cancel();
    return failure(502);
  }

  return new Response(response.body, {
    headers: {
      ...privateHeaders,
      'Content-Type': type,
      'Content-Disposition': disposition,
    },
  });
}
