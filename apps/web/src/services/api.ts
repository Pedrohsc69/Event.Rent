const apiUrl = process.env.NEXT_PUBLIC_API_URL;

export async function getApiHealth(): Promise<{
  status: string;
  service: string;
}> {
  if (!apiUrl) throw new Error('Configure NEXT_PUBLIC_API_URL.');
  const response = await fetch(`${apiUrl}/health`, { cache: 'no-store' });
  if (!response.ok) throw new Error('Não foi possível consultar a API.');
  return response.json() as Promise<{ status: string; service: string }>;
}
