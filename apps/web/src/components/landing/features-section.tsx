import {
  CalendarSync,
  FileText,
  RotateCcw,
  Speaker,
  Truck,
  Wrench,
  type LucideIcon,
} from 'lucide-react';

type Feature = {
  icon: LucideIcon;
  title: string;
  description: string;
  detail: string;
};

const features: Feature[] = [
  {
    icon: Speaker,
    title: 'Equipamentos',
    description: 'Controle seus equipamentos e acompanhe sua disponibilidade.',
    detail: 'Gestão de itens e kits',
  },
  {
    icon: FileText,
    title: 'Orçamentos',
    description: 'Crie propostas com equipamentos, kits, períodos e valores.',
    detail: 'Propostas comerciais ágeis',
  },
  {
    icon: CalendarSync,
    title: 'Reservas',
    description:
      'Transforme orçamentos aprovados em reservas e organize o calendário operacional.',
    detail: 'Agendamento inteligente',
  },
  {
    icon: Truck,
    title: 'Entregas',
    description: 'Registre e acompanhe a entrega dos equipamentos.',
    detail: 'Logística e despacho',
  },
  {
    icon: RotateCcw,
    title: 'Devoluções',
    description:
      'Controle o retorno dos equipamentos e identifique ocorrências.',
    detail: 'Checklist de recebimento',
  },
  {
    icon: Wrench,
    title: 'Manutenção',
    description:
      'Gerencie equipamentos que precisam de manutenção e acompanhe sua liberação.',
    detail: 'Status técnico e reparos',
  },
];

function FeatureCard({ icon: Icon, title, description, detail }: Feature) {
  return (
    <article className="flex h-full flex-col rounded-xl border border-landing-border bg-white p-6 shadow-xs xl:p-8">
      <div className="mb-6 grid size-12 place-items-center rounded-lg bg-landing-tint text-landing-blue">
        <Icon aria-hidden="true" className="size-6" />
      </div>
      <h3 className="text-xl leading-7 font-bold">{title}</h3>
      <p className="mt-2.5 mb-6 text-sm leading-6">{description}</p>
      <p className="mt-auto border-t border-[#edf2f7] pt-4 text-xs leading-4 font-medium text-landing-link">
        {detail}
      </p>
    </article>
  );
}

export function FeaturesSection() {
  return (
    <section
      id="recursos"
      aria-labelledby="features-title"
      className="border-y border-landing-border bg-landing-surface py-14 md:py-[76px] xl:py-24"
    >
      <div className="landing-container">
        <h2
          id="features-title"
          className="landing-title text-center text-3xl leading-10 font-extrabold text-landing-ink md:text-4xl"
        >
          Principais Recursos
        </h2>
        <p className="mx-auto mt-4 max-w-[700px] text-center text-lg leading-7">
          Tudo o que sua locadora precisa para operar com segurança, rapidez e
          máxima eficiência.
        </p>
        <ul className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:mt-16 xl:gap-8">
          {features.map((feature) => (
            <li key={feature.title}>
              <FeatureCard {...feature} />
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
