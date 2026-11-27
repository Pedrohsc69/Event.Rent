import { IncidentChargesScreen } from '@/components/incident-charges/incident-charges-screen';

export default function LoadingIncidentCharges() {
  const initial = { status: 'loading' } as const;
  return (
    <IncidentChargesScreen
      initialIncidents={initial}
      initialCharges={initial}
    />
  );
}
