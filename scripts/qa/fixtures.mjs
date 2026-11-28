import { randomBytes, randomUUID } from 'node:crypto';

export const apiOrigin = 'http://localhost:3001/api';
export const webOrigin = 'http://localhost:3000';
export const password = 'homologacao-local-' + randomBytes(8).toString('hex');
export const email = () => randomUUID() + '@example.com';
export const offset = (minutes) =>
  new Date(Date.now() + minutes * 60000).toISOString();

export function cnpj() {
  const base = 'A' + randomBytes(6).toString('hex').slice(0, 11).toUpperCase();
  const digit = (value, weights) => {
    const remainder =
      weights.reduce(
        (sum, weight, i) => sum + weight * (value.charCodeAt(i) - 48),
        0,
      ) % 11;
    return remainder < 2 ? 0 : 11 - remainder;
  };
  const first = base + digit(base, [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
  return first + digit(first, [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
}

export async function api(
  path,
  { method = 'GET', body, token, status = body ? 201 : 200 } = {},
) {
  const response = await fetch(apiOrigin + '/' + path, {
    method,
    headers: {
      ...(token && { Authorization: 'Bearer ' + token }),
      ...(body && { 'Content-Type': 'application/json' }),
    },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(10000),
  });
  if (response.status !== status) {
    const error = await response.json().catch(() => null);
    throw new Error(
      `${method} ${path}: HTTP ${response.status} (${error?.message ?? 'erro de API'})`,
    );
  }
  return status === 204 ? undefined : response.json();
}

export async function login(address, secret = password) {
  return api('auth/login', {
    method: 'POST',
    body: { email: address, password: secret },
    status: 200,
  });
}

export async function register(name = 'Empresa sintética', address = email()) {
  const { companyId } = await api('auth/register', {
    method: 'POST',
    body: {
      companyName: name,
      cnpj: cnpj(),
      administratorName: 'Admin de homologação',
      email: address,
      password,
    },
  });
  const { accessToken } = await login(address);
  return { address, companyId, token: accessToken };
}

export async function seedCompany(
  account,
  equipmentCount,
  reservationCount,
  operations = false,
) {
  const { token } = account;
  const post = (path, body, status) =>
    api(path, { method: 'POST', token, body, status });
  const client = await post('clients', {
    name: 'Cliente sintético QA',
    kind: 'individual',
    document: '52998224725',
  });
  const category = await post('categories', { name: 'Categoria sintética' });
  const equipment = [];
  for (let i = 0; i < equipmentCount; i++) {
    equipment.push(
      await post('equipment', {
        categoryId: category.id,
        name: 'Equipamento sintético ' + (i + 1),
        characteristics: 'Descrição de homologação',
        initialQuantity: 20,
        dailyRateCents: 1247,
      }),
    );
  }
  const kit = await post('kits', {
    name: 'Kit sintético',
    dailyRateCents: 3500,
    items: [{ equipmentId: equipment[0].id, quantity: 2 }],
  });
  const reservations = [];
  for (let i = 0; i < reservationCount; i++) {
    const startAt = offset(i ? 30 + i * 20 : 2);
    const endAt = offset(i ? 45 + i * 20 : 10);
    const event = await post('events', {
      clientId: client.id,
      name: 'Evento sintético ' + (i + 1),
      startAt,
      endAt,
    });
    const quote = await post('quotes', {
      clientId: client.id,
      eventId: event.id,
      startAt,
      endAt,
      lines: [
        { equipmentId: equipment[i % equipment.length].id, quantity: 2 },
        ...(i === 0 ? [{ kitId: kit.id, quantity: 1 }] : []),
      ],
    });
    const quotePath = 'quotes/' + quote.id;
    const version = async () =>
      (await api(quotePath, { token })).details.quote.version;
    await post(quotePath + '/send', { version: await version() }, 200);
    await post(quotePath + '/approve', { version: await version() }, 200);
    reservations.push(await post(quotePath + '/convert-to-reservation', {}));
  }
  const equipmentId = equipment[0].id;
  const reservationId = reservations[0].id;
  if (operations) {
    const { details } = await api('reservations/' + reservationId, { token });
    await post('deliveries', {
      reservationId,
      receivedBy: 'Destinatário sintético',
      effectiveAt: offset(0),
      items: details.items.map(({ id, quantity }) => ({
        itemId: id,
        quantity,
      })),
    });
    await post('returns', {
      reservationId,
      effectiveAt: offset(0),
      items: [
        {
          equipmentId,
          returned: 3,
          damaged: 1,
          lost: 1,
          damageDescription: 'Avaria sintética',
          lossDescription: 'Perda sintética',
        },
      ],
    });
    const settled = await api('reservations/' + reservationId, { token });
    const damage = settled.details.operational.incidents.find(
      ({ type }) => type === 'AVARIA',
    );
    await post('incidents/' + damage.id + '/charges', {
      description: 'Cobrança sintética',
      valueCents: 1050,
    });
    await post('maintenance', {
      equipmentId,
      incidentId: damage.id,
      quantity: 1,
      description: 'Manutenção sintética',
    });
  }
  return {
    equipmentId,
    clientId: client.id,
    reservationId,
    reservationIds: reservations.map(({ id }) => id),
  };
}
