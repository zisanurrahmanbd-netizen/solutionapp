import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  Handshake,
  Plus,
  Puzzle,
  Quote,
  Rocket,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useBranding } from '../context/BrandingContext';
import { useToast } from '../components/ui/Toast';
import { PlanCheckoutModal } from '../components/PlanCheckoutModal';
import { PaymentResultModal } from '../components/PaymentResultModal';
import {
  PLANS,
  CUSTOM_PLAN_CARD,
  Plan,
} from '../services/subscriptionService';

// Relative to the app base so images work on a custom domain and on a repo subpath.
const asset = (path: string) => `${import.meta.env.BASE_URL}${path}`;

interface PublicSiteProps {
  onSignIn: () => void;
}

const APPROACH = [
  {
    n: '1',
    title: 'Choose & Activate',
    text: 'Pick Starter, Pro, Premium or Custom. See the price, the functions and the expiry rule before you start.',
  },
  {
    n: '2',
    title: 'Add Your Company',
    text: 'Our admin creates your company, assigns users and sets your package limits with you.',
  },
  {
    n: '3',
    title: 'Run Your Team',
    text: 'Company Owner, Manager and Agent roles work together inside one workspace for files, collections and reports.',
  },
  {
    n: '4',
    title: 'Stay in Control',
    text: 'Track progress in real time and renew any time. The workspace locks automatically when the plan ends.',
  },
];

type ServiceItem = {
  slug: string;
  title: string;
  text: string;
  img: string;
  heroImg: string;
  strategyImg: string;
  capabilitiesIntro: string;
  capabilities: [string, string][];
  solution: string;
  quote: string;
  strategyTitle: string;
  strategyText: string;
};

const SERVICES: ServiceItem[] = [
  {
    slug: 'recovery-collection-operations',
    title: 'Recovery & Collection Operations',
    text: 'Track bank and MNC files, agents, collections and reports in one clear workspace.',
    img: asset('images/team.jpg'),
    heroImg: asset('images/service-recovery.jpg'),
    strategyImg: asset('images/challenge.jpg'),
    capabilitiesIntro:
      'We help banks, NBFIs and recovery agencies run every file, agent and collection from one clear workspace. Our team combines field experience with simple digital tools, so your staff spend less time on paper and more time on recovery.',
    capabilities: [
      ['Case Tracking', 'See every file, its stage and the next action in one place.'],
      ['Agent Assignment', 'Give each case to the right agent and follow the visit.'],
      ['Collection Reports', 'Get daily totals, expiry alerts and clear summaries for management.'],
    ],
    solution:
      'Every agency works in its own way. That is why we set up your workflow, your roles and your reports with you. From the first upload to the final report, your data stays in one place and every user sees only what their role allows.',
    quote: 'Good recovery work starts with clear records, not with more phone calls.',
    strategyTitle: 'A Strategy That Delivers',
    strategyText:
      'Our approach blends field discipline, clear process and live data. We help your team focus on the right cases at the right time. The result is faster follow-up, better collections and reports you can trust.',
  },
  {
    slug: 'live-field-tracking',
    title: 'Live Field Tracking',
    text: 'See agent locations, device sessions and visit updates across your team as work happens.',
    img: asset('images/hero-3.jpg'),
    heroImg: asset('images/service-tracking.jpg'),
    strategyImg: asset('images/handshake.jpg'),
    capabilitiesIntro:
      'Field work should not be a black box. Our live tracking shows where your agents are, which cases they visit and when they check in. Managers can support the field team in real time and answer client questions with facts.',
    capabilities: [
      ['Live Location', 'See agent positions on a map during working hours.'],
      ['Visit Check-ins', 'Log each visit with time, place and a short note.'],
      ['Device Sessions', 'Know which device is active and stop account sharing.'],
    ],
    solution:
      'We connect the field to the office in one simple flow. Agents use their phones to check in, and managers see the full picture on one screen. No extra hardware is needed, and every record is saved for audit.',
    quote: 'You cannot manage what you cannot see. Live data turns field work into a clear plan.',
    strategyTitle: 'Visibility That Builds Trust',
    strategyText:
      'With clear location data and visit records, your clients get honest updates and your team gets fair credit for its work. We tune the tracking rules to your policy, so privacy and control stay in your hands.',
  },
  {
    slug: 'plan-access-control',
    title: 'Plan & Access Control',
    text: 'Give every company clear roles, expiry dates and automatic lock rules you can trust.',
    img: asset('images/challenge.jpg'),
    heroImg: asset('images/service-access.jpg'),
    strategyImg: asset('images/team.jpg'),
    capabilitiesIntro:
      'Each company on the platform gets its own space, roles and plan. You decide who can see files, assign work or view reports. Our plan rules check the date and time and lock the workspace when a plan ends.',
    capabilities: [
      ['Three Roles', 'Company Owner, Manager and Agent, each with clear rights.'],
      ['Plan Limits', 'Set the modules and limits for each company plan.'],
      ['Auto Expiry', 'Lock the workspace on the expiry date and time, without manual work.'],
    ],
    solution:
      'We remove the guesswork from access. The admin sets the plan, the owner manages the team, and the system enforces the rules on the server. No one can change their own access from the browser.',
    quote: 'Clear rules protect your data and keep every team member on the right page.',
    strategyTitle: 'Control Without Extra Work',
    strategyText:
      'Our access model is simple to run and hard to break. You add a company in minutes, assign users, and the platform handles expiry, renewals and role limits. Your team stays focused on recovery, not on admin.',
  },
];

const INDUSTRIES = [
  { label: 'Banks & NBFIs', cls: 'bg-[#4059ff] text-white' },
  { label: 'Recovery Agencies', cls: 'bg-[#ffd57e] text-[#111]' },
  { label: 'Fintech', cls: 'bg-[#ffb39d] text-[#111]' },
  { label: 'Leasing & Finance', cls: 'bg-[#8bd3c7] text-[#111]' },
  { label: 'Credit Card Ops', cls: 'bg-[#ffc9cc] text-[#111]' },
  { label: 'Telecom', cls: 'bg-[#ff5a36] text-white' },
  { label: 'Retail & E-commerce', cls: 'bg-[#8fc4ff] text-white' },
  { label: 'Corporates', cls: 'bg-[#3f55d9] text-white' },
];

const CLIENT_NAMES = [
  'BANK RECOVERY',
  'FIELD COLLECTION',
  'CONTACT VERIFY',
  'LEGAL DESK',
  'CREDIT OPS',
  'RECOVERY TEAMS',
];

const TESTIMONIALS = [
  {
    quote: 'RecoveryCORE keeps our files, agents and collections in one place. We can see every plan and expiry date without a spreadsheet.',
    by: 'Head of Collections, Bank',
    img: asset('images/hero-1.jpg'),
  },
  {
    quote: 'The role system is clear. Company owners, managers and agents see only what they need, and the workspace locks on time.',
    by: 'Operations Lead, Recovery Agency',
    img: asset('images/challenge.jpg'),
  },
];

const Tag: React.FC<{ children: React.ReactNode; light?: boolean }> = ({ children, light }) => (
  <span
    className={`inline-block rounded-[4px] px-2.5 py-1 text-[11px] font-semibold uppercase leading-none tracking-[0.06em] ${
      light ? 'bg-white text-black' : 'bg-black text-white'
    }`}
  >
    {children}
  </span>
);

const readServiceFromHash = (): ServiceItem | null => {
  const match = window.location.hash.match(/^#service\/(.+)$/);
  if (!match) return null;
  const slug = decodeURIComponent(match[1]);
  return SERVICES.find((service) => service.slug === slug) || null;
};

const readSlugFromHash = (): string | null => {
  try {
    return readServiceFromHash()?.slug ?? null;
  } catch (_) {
    return null;
  }
};

interface ServiceDetailProps {
  service: ServiceItem;
  others: ServiceItem[];
  onBack: () => void;
  onOpen: (slug: string) => void;
  onTalk: () => void;
}

const ServiceDetail: React.FC<ServiceDetailProps> = ({ service, others, onBack, onOpen, onTalk }) => (
  <main>
    <section className="mx-auto max-w-[1200px] px-5 pb-10 pt-4 sm:px-8 sm:pt-8">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-2 text-sm font-semibold text-black/70 transition hover:text-black"
      >
        <ArrowLeft className="h-4 w-4" /> All Services
      </button>
      <div className="mx-auto mt-6 max-w-[900px] text-center">
        <Tag>Our Service</Tag>
        <h1 className="mt-4 text-[38px] font-medium leading-[1.02] tracking-[-0.05em] sm:text-[56px] lg:text-[64px]">
          {service.title}
        </h1>
        <p className="mx-auto mt-5 max-w-[640px] text-[15px] leading-7 text-black/75 sm:text-[17px]">{service.text}</p>
      </div>
      <div className="mt-10 aspect-[16/10] overflow-hidden rounded-[26px] sm:aspect-[16/9]">
        <img src={service.heroImg} alt={service.title} className="h-full w-full object-cover" />
      </div>
    </section>

    <section className="mx-auto max-w-[1200px] px-5 pb-20 sm:px-8 sm:pb-28">
      <div className="grid gap-10 lg:grid-cols-[1fr_380px] lg:gap-16">
        <div>
          <h2 className="text-[32px] font-medium leading-[1.05] tracking-[-0.045em] sm:text-[44px] lg:text-[52px]">Our Capabilities</h2>
          <p className="mt-5 max-w-[680px] text-[15px] leading-7 text-black/75">{service.capabilitiesIntro}</p>
          <ul className="mt-5 list-disc space-y-2.5 pl-5 text-[15px] leading-7 text-black/80 marker:text-black">
            {service.capabilities.map(([name, detail]) => (
              <li key={name}>
                <b className="font-semibold">{name}</b> – {detail}
              </li>
            ))}
          </ul>

          <h2 className="mt-14 text-[32px] font-medium leading-[1.05] tracking-[-0.045em] sm:text-[44px] lg:text-[52px]">The Solution</h2>
          <p className="mt-5 max-w-[680px] text-[15px] leading-7 text-black/75">{service.solution}</p>
          <blockquote className="mt-8 rounded-[14px] bg-[#9c9c9c] px-6 py-6 text-[17px] font-medium leading-7 tracking-[-0.02em] text-[#111] sm:px-8 sm:text-[19px]">
            “{service.quote}”
          </blockquote>

          <div data-scroll-zoom className="mt-12 aspect-[4/3] overflow-hidden rounded-[22px]">
            <img src={service.strategyImg} alt={service.strategyTitle} className="h-full w-full object-cover" />
          </div>
          <h2 className="mt-8 text-[32px] font-medium leading-[1.05] tracking-[-0.045em] sm:text-[44px] lg:text-[52px]">{service.strategyTitle}</h2>
          <p className="mt-5 max-w-[680px] text-[15px] leading-7 text-black/75">{service.strategyText}</p>
        </div>

        <aside className="lg:sticky lg:top-28 lg:self-start">
          <div className="relative overflow-hidden rounded-[24px] bg-[#9c9c9c] p-8 text-[#111]">
            <h3 className="max-w-[250px] text-[28px] font-medium leading-[1.08] tracking-[-0.04em] sm:text-[32px]">
              Transform Your Business Today
            </h3>
            <p className="mt-4 max-w-[280px] text-sm leading-6 text-black/75 sm:text-[15px]">
              Partner with us to achieve your business goals and unlock your full potential. Start your journey toward
              success today!
            </p>
            <button
              type="button"
              onClick={onTalk}
              className="mt-6 rounded-full bg-black px-7 py-3.5 text-sm font-semibold text-white transition hover:bg-[#222]"
            >
              Let&apos;s Talk
            </button>
            <div className="pointer-events-none relative mt-10 h-[250px]">
              <div className="absolute left-1/2 top-0 h-[130px] w-[220px] -translate-x-1/2 rounded-t-full bg-[#2a2a2a]" />
              <div className="absolute bottom-0 left-1/2 h-[130px] w-[220px] -translate-x-1/2 rounded-t-full bg-[#ff5a36]" />
            </div>
          </div>
        </aside>
      </div>
    </section>

    <section className="mx-auto max-w-[1200px] px-5 pb-20 sm:px-8 sm:pb-28">
      <h2 className="text-center text-[38px] font-medium leading-[1.02] tracking-[-0.05em] sm:text-[56px] lg:text-[64px]">
        Check Other Services
      </h2>
      <div className="mt-10 grid gap-6 md:grid-cols-2">
        {others.map((other) => (
          <button
            key={other.slug}
            type="button"
            onClick={() => onOpen(other.slug)}
            data-scroll-zoom
            className="group relative block aspect-[16/11] w-full overflow-hidden rounded-[22px] bg-black text-left"
          >
            <img src={other.heroImg} alt={other.title} className="absolute inset-0 h-full w-full object-cover" />
            <span className="absolute inset-0 bg-gradient-to-b from-black/35 via-black/10 to-black/85" />
            <span className="relative flex h-full flex-col justify-between p-6 sm:p-7">
              <span className="flex items-start justify-between gap-3">
                <span className="text-xl font-semibold leading-tight text-white sm:text-[22px]">{other.title}</span>
                <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full bg-white/20 text-white backdrop-blur-sm transition group-hover:bg-white group-hover:text-black">
                  <Plus className="h-5 w-5" />
                </span>
              </span>
              <span className="max-w-[340px] text-sm leading-6 text-white/90 sm:text-[15px]">{other.text}</span>
            </span>
          </button>
        ))}
      </div>
    </section>
  </main>
);

const ABOUT_STATEMENTS = [
  'Expert advice to streamline operations and accelerate growth.',
  "Tailored to your brand's needs & designed to enhance your business",
];

const ABOUT_VALUES = [
  {
    title: 'Reliability',
    text: 'Count on us for dependable, consistent service, ensuring results that build trust at every step.',
    color: '#ff5a36',
    Icon: Handshake,
  },
  {
    title: 'Innovation',
    text: 'We craft forward-thinking solutions, keeping your business ahead of evolving challenges.',
    color: '#8bd3c7',
    Icon: Rocket,
  },
  {
    title: 'Integrity',
    text: 'We work with honesty and clear records. Every case and report follows the same fair rules.',
    color: '#4059ff',
    Icon: Puzzle,
  },
  {
    title: 'Security',
    text: 'Your data and user access stay protected by roles, plans and server-side checks.',
    color: '#ffd57e',
    Icon: ShieldCheck,
  },
];

const ABOUT_TEAM = [
  { name: 'Alex Turner', role: 'CEO & Founder', img: asset('images/hero-3.jpg') },
  { name: 'Sophia Lee', role: 'Chief Marketing Officer', img: asset('images/hero-2.jpg') },
  { name: 'Emma Clark', role: 'Head of Operations', img: asset('images/challenge.jpg') },
  { name: 'John Miller', role: 'Lead Developer', img: asset('images/hero-1.jpg') },
];

const FlowerBadge: React.FC<{ color: string; children: React.ReactNode }> = ({ color, children }) => {
  const petals = Array.from({ length: 16 }, (_, i) => {
    const angle = (i / 16) * Math.PI * 2;
    return { cx: 60 + Math.cos(angle) * 36, cy: 60 + Math.sin(angle) * 36 };
  });
  return (
    <span className="relative inline-flex h-[112px] w-[112px] items-center justify-center sm:h-[130px] sm:w-[130px]">
      <svg viewBox="0 0 120 120" className="absolute inset-0 h-full w-full" aria-hidden="true">
        <g fill={color}>
          {petals.map((petal, i) => (
            <circle key={i} cx={petal.cx} cy={petal.cy} r={17} />
          ))}
          <circle cx={60} cy={60} r={38} />
        </g>
      </svg>
      <span className="relative text-white">{children}</span>
    </span>
  );
};

const readAboutFromHash = (): boolean => {
  try {
    return window.location.hash === '#about-us';
  } catch (_) {
    return false;
  }
};

interface AboutPageProps {
  onBack: () => void;
  onJoin: () => void;
}

const AboutPage: React.FC<AboutPageProps> = ({ onBack, onJoin }) => {
  const [statement, setStatement] = useState(0);

  useEffect(() => {
    const id = window.setInterval(() => {
      setStatement((value) => (value + 1) % ABOUT_STATEMENTS.length);
    }, 4000);
    return () => window.clearInterval(id);
  }, []);

  return (
    <main>
      {/* About hero */}
      <section className="mx-auto max-w-[1200px] px-5 pb-10 pt-4 sm:px-8 sm:pt-8">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm font-semibold text-black/70 transition hover:text-black"
        >
          <ArrowLeft className="h-4 w-4" /> Home
        </button>
        <div className="mt-6">
          <Tag>About Us</Tag>
          <h1 className="mt-4 max-w-[920px] text-[42px] font-medium leading-[0.98] tracking-[-0.055em] sm:text-[64px] lg:text-[82px]">
            Everything We Do, Founded on Our Core Values
          </h1>
          <p className="mt-6 max-w-[640px] text-[15px] leading-7 text-black/75 sm:text-[17px]">
            Discover our story, principles, and the fervor that prompts us to provide outstanding services for
            companies akin to yours.
          </p>
        </div>

        <div className="mt-10 grid gap-3 sm:grid-cols-[1.9fr_1fr] sm:gap-4">
          <div data-scroll-zoom className="h-[240px] overflow-hidden rounded-[24px] sm:h-[420px]">
            <img src={asset('images/team.jpg')} alt="Team working at desks" className="h-full w-full object-cover" />
          </div>
          <div data-scroll-zoom className="h-[240px] overflow-hidden rounded-[24px] sm:h-[420px]">
            <img src={asset('images/service-recovery.jpg')} alt="Team members in the office" className="h-full w-full object-cover" />
          </div>
        </div>

        <div className="mt-10 grid gap-5 sm:grid-cols-3">
          {[
            ['100%', 'Client Satisfaction'],
            ['12+', 'Years in the Sector'],
            ['24/7', 'Live Team Visibility'],
          ].map(([big, small]) => (
            <div key={big} className="rounded-[20px] bg-black px-6 py-10 text-center text-white">
              <div className="text-[46px] font-medium leading-none tracking-[-0.05em] sm:text-[58px]">{big}</div>
              <div className="mt-4 text-sm font-semibold sm:text-base">{small}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Our story */}
      <section className="mx-auto max-w-[1200px] px-5 py-14 sm:px-8 sm:py-20">
        <Tag>Our Story</Tag>
        <h2 className="mt-4 max-w-[900px] text-[38px] font-medium leading-[1.02] tracking-[-0.05em] sm:text-[56px] lg:text-[64px]">
          Story of Passion, Growth, and Dedication
        </h2>
        <div className="mt-8 grid gap-8 md:grid-cols-2 lg:gap-16">
          <p className="text-[15px] leading-7 text-black/75">
            Our journey started as a humble undertaking with colossal aspirations, evolving into a flourishing
            establishment committed to fortifying businesses. From the outset, our mission centered around devising
            insightful strategies that address actual challenges and facilitate our clients&apos; triumph. During our
            progression, we&apos;ve welcomed innovation and remained unwavering in our principles.
          </p>
          <p className="text-[15px] leading-7 text-black/75">
            We&apos;ve forged enduring partnerships that motivate us constantly. Our path is ignited by enthusiasm,
            propelled by proficiency, and directed by the conviction that victory is a mutual accomplishment. In unison
            with our clientele, we&apos;ve converted obstacles into possibilities, one endeavor at a time.
          </p>
        </div>
        <blockquote className="mt-10 rounded-[14px] bg-[#9c9c9c] px-6 py-6 text-[20px] font-medium leading-[1.35] tracking-[-0.02em] text-[#111] sm:px-10 sm:py-8 sm:text-[28px]">
          Impressive feats are erected on solid confidence, integrated teamwork, and the unyielding quest for
          superiority which triggers advancement.
        </blockquote>
      </section>

      {/* Statement banner */}
      <section className="relative h-[300px] overflow-hidden sm:h-[440px]" aria-label="About our work">
        <img
          src={asset('images/about-meeting.jpg')}
          alt="Team meeting with coffee and a tablet"
          className="absolute inset-0 h-full w-full object-cover"
        />
        <div className="absolute inset-0 bg-black/40" />
        <div className="relative mx-auto flex h-full max-w-[1200px] items-center justify-center px-5 text-center sm:px-8">
          <p
            key={statement}
            className="about-statement max-w-[1040px] text-[28px] font-medium leading-[1.06] tracking-[-0.04em] text-white sm:text-[44px] lg:text-[55px]"
          >
            {ABOUT_STATEMENTS[statement]}
          </p>
        </div>
      </section>

      {/* Our mission */}
      <section className="mx-auto max-w-[1200px] px-5 py-20 text-center sm:px-8 sm:py-28">
        <Tag>Our Mission</Tag>
        <h2 className="mx-auto mt-4 max-w-[860px] text-[38px] font-medium leading-[1.02] tracking-[-0.05em] sm:text-[56px] lg:text-[64px]">
          Delivering Trust, Reliability, and Excellence
        </h2>
        <p className="mx-auto mt-6 max-w-[760px] text-[15px] leading-7 text-black/75">
          Our mission is to provide tailored solutions with a focus on transparency, dependability, and client
          satisfaction. We strive to build lasting relationships by prioritizing the unique needs of every business we
          serve.
        </p>
        <div className="mt-14 grid gap-x-10 gap-y-14 sm:grid-cols-2">
          {ABOUT_VALUES.map(({ title, text, color, Icon }) => (
            <div key={title} className="flex flex-col items-center">
              <FlowerBadge color={color}>
                <Icon className="h-9 w-9 sm:h-10 sm:w-10" strokeWidth={1.8} />
              </FlowerBadge>
              <h3 className="mt-6 text-[24px] font-medium tracking-[-0.03em] sm:text-[28px]">{title}</h3>
              <p className="mx-auto mt-3 max-w-[340px] text-sm leading-6 text-black/75 sm:text-[15px]">{text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Meet our team */}
      <section className="mx-auto max-w-[1200px] px-5 pb-20 sm:px-8 sm:pb-28">
        <div className="grid items-start gap-10 lg:grid-cols-[1fr_1.35fr] lg:gap-16">
          <div>
            <Tag>Meet Our Team</Tag>
            <h2 className="mt-4 max-w-[380px] text-[38px] font-medium leading-[1.02] tracking-[-0.05em] sm:text-[56px] lg:text-[64px]">
              Our Dedicated Team
            </h2>
            <button
              type="button"
              onClick={onJoin}
              className="mt-8 rounded-full bg-black px-8 py-3.5 text-sm font-semibold text-white transition hover:bg-[#222]"
            >
              Join Us
            </button>
          </div>
          <div className="grid grid-cols-2 gap-4 sm:gap-6">
            {ABOUT_TEAM.map((member) => (
              <div key={member.name} className="relative aspect-[4/5] overflow-hidden rounded-[20px] bg-black">
                <img src={member.img} alt={member.name} className="absolute inset-0 h-full w-full object-cover object-top" />
                <span className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/10 to-transparent" />
                <span className="absolute inset-x-4 bottom-4 sm:inset-x-6 sm:bottom-6">
                  <span className="block text-lg font-semibold leading-tight text-white sm:text-[22px]">{member.name}</span>
                  <span className="mt-1 block text-xs text-white/85 sm:text-sm">{member.role}</span>
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>
    </main>
  );
};

export const PublicSite: React.FC<PublicSiteProps> = ({ onSignIn }) => {
  const { showToast } = useToast();
  const { branding } = useBranding();
  const [checkoutPlan, setCheckoutPlan] = useState<Plan | null>(null);
  const [serviceSlug, setServiceSlug] = useState<string | null>(() => readSlugFromHash());
  const [aboutOpen, setAboutOpen] = useState(() => readAboutFromHash());
  const [servicesMenuOpen, setServicesMenuOpen] = useState(false);
  const [showHeader, setShowHeader] = useState(true);
  const [cursorDotOn, setCursorDotOn] = useState(false);
  const lastScrollY = useRef(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const cursorDotRef = useRef<HTMLDivElement>(null);
  const statementsRef = useRef<HTMLElement>(null);
  const statementOneRef = useRef<HTMLDivElement>(null);
  const statementTwoRef = useRef<HTMLDivElement>(null);
  const activeService = serviceSlug ? SERVICES.find((service) => service.slug === serviceSlug) || null : null;

  // Service and About views follow the URL hash, so browser Back returns to the landing page.
  useEffect(() => {
    const sync = () => {
      setServiceSlug(readSlugFromHash());
      setAboutOpen(readAboutFromHash());
      window.scrollTo({ top: 0, behavior: 'auto' });
    };
    window.addEventListener('popstate', sync);
    window.addEventListener('hashchange', sync);
    return () => {
      window.removeEventListener('popstate', sync);
      window.removeEventListener('hashchange', sync);
    };
  }, []);

  const openService = (slug: string) => {
    setServicesMenuOpen(false);
    setAboutOpen(false);
    window.history.pushState(null, '', `#service/${slug}`);
    setServiceSlug(slug);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const openAbout = () => {
    setServicesMenuOpen(false);
    setServiceSlug(null);
    setAboutOpen(true);
    window.history.pushState(null, '', '#about-us');
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const closeService = (thenScrollTo?: string) => {
    window.history.pushState(null, '', `${window.location.pathname}${window.location.search}`);
    setServiceSlug(null);
    setAboutOpen(false);
    if (thenScrollTo) {
      window.setTimeout(() => {
        document.getElementById(thenScrollTo)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 80);
    } else {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  };

  // Scroll zoom-out on every landing photo, with lag for a smooth feel.
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    type ZoomItem = {
      frame: Element;
      img: HTMLImageElement;
      top: number;
      current: number;
      target: number;
      written: number;
    };

    const items: ZoomItem[] = [];
    root.querySelectorAll('[data-scroll-zoom]').forEach((frame) => {
      const img = frame.querySelector('img');
      if (!img) return;
      img.classList.add('scroll-zoom');
      items.push({ frame, img, top: 0, current: 1.25, target: 1.25, written: 1.25 });
    });
    if (!items.length) return;

    let raf = 0;
    let running = false;
    let vh = window.innerHeight || 1;
    let lastTime = 0;

    // Measure the untransformed wrappers once per scroll burst, so the loop reads no layout.
    const measure = () => {
      vh = window.innerHeight || 1;
      for (const item of items) {
        item.top = item.frame.getBoundingClientRect().top + window.scrollY;
      }
    };

    const apply = (item: ZoomItem, value: number) => {
      item.img.style.transform = `translate3d(0, 0, 0) scale(${value.toFixed(4)})`;
      item.written = value;
    };

    const readTargets = () => {
      for (const item of items) {
        const rectTop = item.top - window.scrollY;
        const progress = Math.min(1, Math.max(0, (vh - rectTop) / (vh * 0.9)));
        item.target = 1.25 - progress * 0.25;
      }
    };

    const tick = (now: number) => {
      if (!lastTime) lastTime = now;
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      readTargets();
      // Exponential ease: same feel on 60 Hz and 120 Hz screens.
      const k = 1 - Math.exp(-dt * 6);
      let moving = false;
      for (const item of items) {
        item.current += (item.target - item.current) * k;
        const done = Math.abs(item.target - item.current) < 0.0002;
        if (done) item.current = item.target;
        if (Math.abs(item.current - item.written) > 0.00005) apply(item, item.current);
        if (!done) moving = true;
      }
      if (!moving) {
        running = false;
        for (const item of items) item.img.style.willChange = 'auto';
        return;
      }
      raf = window.requestAnimationFrame(tick);
    };

    const requestFrame = () => {
      if (running || document.hidden) return;
      measure();
      readTargets();
      let needsWork = false;
      for (const item of items) {
        if (Math.abs(item.target - item.current) > 0.0002) needsWork = true;
      }
      if (!needsWork) return;
      for (const item of items) item.img.style.willChange = 'transform';
      running = true;
      lastTime = 0;
      raf = window.requestAnimationFrame(tick);
    };

    measure();
    readTargets();
    for (const item of items) {
      item.current = item.target;
      apply(item, item.current);
    }

    const onScroll = () => requestFrame();
    const onResize = () => requestFrame();
    const onVisibility = () => {
      if (document.hidden) {
        window.cancelAnimationFrame(raf);
        running = false;
      } else {
        requestFrame();
      }
    };
    const fontsReady = document.fonts?.ready;
    if (fontsReady) fontsReady.then(() => requestFrame()).catch(() => undefined);
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onResize, { passive: true });
    window.addEventListener('load', onResize);
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      running = false;
      window.cancelAnimationFrame(raf);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('load', onResize);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [serviceSlug]);

  // Pinned story: the section holds still while statement 1 then statement 2 show up.
  useLayoutEffect(() => {
    const section = statementsRef.current;
    const textOne = statementOneRef.current;
    const textTwo = statementTwoRef.current;
    if (!section || !textOne || !textTwo) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      textOne.style.opacity = '0';
      textTwo.style.opacity = '1';
      return;
    }

    let raf = 0;
    let running = false;
    let sectionTop = 0;
    let travel = 1;
    let vh = window.innerHeight || 1;
    let p = 0;
    let lastTime = 0;

    const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
    const smooth = (t: number) => t * t * (3 - 2 * t);

    const measure = () => {
      vh = window.innerHeight || 1;
      sectionTop = section.getBoundingClientRect().top + window.scrollY;
      travel = Math.max(1, section.offsetHeight - vh);
    };

    const readTarget = () => clamp01((window.scrollY - sectionTop) / travel);

    const paint = () => {
      const inOne = smooth(clamp01((p - 0.02) / 0.16));
      const outOne = smooth(clamp01((p - 0.38) / 0.12));
      const inTwo = smooth(clamp01((p - 0.52) / 0.16));
      textOne.style.opacity = (inOne * (1 - outOne)).toFixed(3);
      textOne.style.transform = `translate3d(0, ${((1 - inOne) * 44 - outOne * 36).toFixed(2)}px, 0)`;
      textTwo.style.opacity = inTwo.toFixed(3);
      textTwo.style.transform = `translate3d(0, ${((1 - inTwo) * 44).toFixed(2)}px, 0)`;
    };

    const tick = (now: number) => {
      if (!lastTime) lastTime = now;
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      const target = readTarget();
      // Exponential ease: same feel on 60 Hz and 120 Hz screens.
      p += (target - p) * (1 - Math.exp(-dt * 7));
      const done = Math.abs(target - p) < 0.0002;
      if (done) p = target;
      paint();
      if (done) {
        running = false;
        return;
      }
      raf = window.requestAnimationFrame(tick);
    };

    const requestFrame = () => {
      if (running || document.hidden) return;
      measure();
      running = true;
      lastTime = 0;
      raf = window.requestAnimationFrame(tick);
    };

    measure();
    p = readTarget();
    paint();

    const onScroll = () => requestFrame();
    const onResize = () => {
      measure();
      p = readTarget();
      paint();
      requestFrame();
    };
    const onVisibility = () => {
      if (document.hidden) {
        window.cancelAnimationFrame(raf);
        running = false;
      } else {
        requestFrame();
      }
    };
    const fontsReady = document.fonts?.ready;
    if (fontsReady) fontsReady.then(() => onResize()).catch(() => undefined);
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onResize, { passive: true });
    window.addEventListener('load', onResize);
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      running = false;
      window.cancelAnimationFrame(raf);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('load', onResize);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [serviceSlug, aboutOpen]);

  // Approach cards slide up into place, one after the other, as they scroll into view.
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const targets = Array.from(root.querySelectorAll<HTMLElement>('[data-reveal]'));
    if (!targets.length) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced || typeof IntersectionObserver === 'undefined') {
      targets.forEach((el) => el.classList.add('is-in'));
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        visible.forEach((entry, i) => {
          const el = entry.target as HTMLElement;
          el.style.transitionDelay = `${i * 100}ms`;
          el.classList.add('is-in');
          io.unobserve(el);
        });
      },
      { threshold: 0.15, rootMargin: '0px 0px -8% 0px' }
    );
    targets.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [serviceSlug, aboutOpen]);

  // Black dot cursor that follows the pointer on the landing page.
  useEffect(() => {
    const dot = cursorDotRef.current;
    if (!dot) return;
    const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    if (!finePointer || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    setCursorDotOn(true);
    const pos = { x: -100, y: -100, tx: -100, ty: -100, scale: 1, tScale: 1, visible: false };
    let raf = 0;
    const onMove = (e: MouseEvent) => {
      pos.tx = e.clientX;
      pos.ty = e.clientY;
      if (!pos.visible) {
        pos.x = pos.tx;
        pos.y = pos.ty;
        pos.visible = true;
        dot.style.opacity = '1';
      }
      const target = e.target as Element | null;
      pos.tScale = target?.closest('a, button, input, select, textarea, [role="button"]') ? 1.9 : 1;
    };
    const onLeave = () => {
      pos.visible = false;
      dot.style.opacity = '0';
    };
    const tick = () => {
      pos.x += (pos.tx - pos.x) * 0.2;
      pos.y += (pos.ty - pos.y) * 0.2;
      pos.scale += (pos.tScale - pos.scale) * 0.15;
      dot.style.transform = `translate3d(${pos.x.toFixed(2)}px, ${pos.y.toFixed(2)}px, 0) translate(-50%, -50%) scale(${pos.scale.toFixed(3)})`;
      raf = window.requestAnimationFrame(tick);
    };
    window.addEventListener('mousemove', onMove, { passive: true });
    document.documentElement.addEventListener('mouseleave', onLeave);
    raf = window.requestAnimationFrame(tick);
    return () => {
      window.removeEventListener('mousemove', onMove);
      document.documentElement.removeEventListener('mouseleave', onLeave);
      window.cancelAnimationFrame(raf);
      setCursorDotOn(false);
    };
  }, []);

  useEffect(() => {
    lastScrollY.current = window.scrollY;
    let ticking = false;
    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(() => {
        const y = window.scrollY;
        const last = lastScrollY.current;
        if (y <= 60) {
          setShowHeader(true);
          lastScrollY.current = y;
        } else if (y > last + 6) {
          setShowHeader(false);
          lastScrollY.current = y;
        } else if (y < last - 6) {
          setShowHeader(true);
          lastScrollY.current = y;
        }
        ticking = false;
      });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const brandName = branding.headerText || 'RecoveryCORE';

  const choosePlan = (plan: Plan) => {
    if (!plan.selfServe) {
      showToast('Premium and Custom plans are set up by our team. Contact support to activate one.', { kind: 'info' });
      return;
    }
    setCheckoutPlan(plan);
  };

  const scrollTo = (id: string) => {
    if (activeService || aboutOpen) {
      closeService(id);
      return;
    }
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div ref={rootRef} className={`min-h-screen scroll-smooth bg-[#f7f5f2] pt-[82px] text-[#111111] sm:pt-[94px] ${cursorDotOn ? 'custom-cursor-active' : ''}`}>
      <div
        ref={cursorDotRef}
        aria-hidden="true"
        className="pointer-events-none fixed left-0 top-0 z-[9999] h-3.5 w-3.5 rounded-full bg-black opacity-0 transition-opacity duration-200"
        style={{ transform: 'translate3d(-100px, -100px, 0)' }}
      />
      {/* Header — hides on scroll down, shows on scroll up */}
      <header className={`fixed inset-x-0 top-0 z-50 px-4 pt-4 transition-all duration-300 ease-out sm:px-6 sm:pt-5 ${
        showHeader ? 'translate-y-0 opacity-100' : '-translate-y-[130%] opacity-0 pointer-events-none'
      }`}>
        <div className="relative mx-auto max-w-[1240px]" onMouseLeave={() => setServicesMenuOpen(false)}>
        <div className="flex h-[66px] items-center justify-between gap-3 rounded-full border-2 border-black bg-white pl-5 pr-2 sm:h-[74px] sm:pl-7 sm:pr-3">
          <a href="#top" className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-9 w-9 flex-shrink-0 items-center justify-center overflow-hidden rounded-full bg-black text-white">
              {branding.customLogoUrl ? (
                <img src={branding.customLogoUrl} alt="Logo" className="h-full w-full object-cover" onError={(e) => (e.currentTarget.style.display = 'none')} />
              ) : (
                <i className={`fa-solid ${branding.logoIcon || 'fa-vault'} text-sm`}></i>
              )}
            </div>
            <div className="min-w-0">
              <div className="truncate text-[18px] font-black uppercase leading-none tracking-[-0.06em] sm:text-[21px]">{brandName}</div>
              <div className="mt-1 hidden text-[7px] font-semibold uppercase tracking-[0.26em] text-black/55 sm:block">
                Recovery Operations
              </div>
            </div>
          </a>

          <nav className="hidden items-center gap-7 text-[15px] font-medium text-black/85 lg:flex xl:gap-10">
            <button
              type="button"
              onMouseEnter={() => setServicesMenuOpen(true)}
              onClick={() => { setServicesMenuOpen(false); scrollTo('services'); }}
              className="transition hover:text-black"
            >
              Services
            </button>
            <button type="button" onMouseEnter={() => setServicesMenuOpen(false)} onClick={openAbout} className="transition hover:text-black">About Us</button>
            <button type="button" onMouseEnter={() => setServicesMenuOpen(false)} onClick={() => scrollTo('pricing')} className="transition hover:text-black">Pricing</button>
            <button type="button" onMouseEnter={() => setServicesMenuOpen(false)} onClick={() => scrollTo('cases')} className="transition hover:text-black">Case Studies</button>
          </nav>

          <div className="flex flex-shrink-0 items-center gap-2">
            <button type="button" onClick={onSignIn} className="hidden px-3 text-sm font-semibold text-black/80 transition hover:text-black sm:block">
              Sign in
            </button>
            <button
              type="button"
              onClick={() => scrollTo('pricing')}
              className="rounded-full bg-black px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#222] sm:px-8 sm:py-3.5"
            >
              Let&apos;s Talk
            </button>
          </div>
        </div>

          {servicesMenuOpen && (
            <div className="absolute inset-x-0 top-full z-50 hidden pt-2 lg:block">
              <div className="rounded-[26px] bg-white p-3 shadow-[0_24px_60px_rgba(0,0,0,0.18)]">
                <div className="grid grid-cols-3 gap-3">
                  {SERVICES.map((service) => (
                    <button
                      key={service.slug}
                      type="button"
                      onClick={() => openService(service.slug)}
                      className="group relative block aspect-[4/3] w-full overflow-hidden rounded-[18px] bg-black text-left"
                    >
                      <img
                        src={service.heroImg}
                        alt={service.title}
                        className="absolute inset-0 h-full w-full object-cover transition duration-500 group-hover:scale-105"
                      />
                      <span className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/10 to-transparent" />
                      <span className="absolute inset-x-4 bottom-4 flex items-center justify-between gap-3">
                        <span className="text-lg font-semibold leading-tight text-white xl:text-[21px]">{service.title}</span>
                        <span className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full bg-black text-white transition group-hover:bg-white group-hover:text-black">
                          <ArrowUpRight className="h-4 w-4" />
                        </span>
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </header>

      <div id="top" />

      {activeService ? (
        <ServiceDetail
          service={activeService}
          others={SERVICES.filter((service) => service.slug !== activeService.slug)}
          onBack={() => closeService()}
          onOpen={openService}
          onTalk={() => scrollTo('pricing')}
        />
      ) : aboutOpen ? (
        <AboutPage onBack={() => closeService()} onJoin={() => scrollTo('pricing')} />
      ) : (
      <>
      {/* Hero image band — continuous right-to-left loop */}
      <section className="relative mt-5 h-[250px] overflow-hidden sm:mt-7 sm:h-[430px] lg:h-[460px]" aria-label="Recovery team photo gallery">
        <div className="hero-marquee flex h-full w-max items-end">
          {[0, 1].map((copy) => (
            <div
              key={copy}
              className="flex h-full flex-shrink-0 items-end gap-4 pr-4 sm:gap-6 sm:pr-6"
              aria-hidden={copy === 1}
            >
              <div data-scroll-zoom className="h-full w-[165px] flex-shrink-0 overflow-hidden rounded-t-full sm:w-[310px] lg:w-[330px]">
                <img src={asset('images/hero-1.jpg')} alt="Recovery team member with phone" className="h-full w-full object-cover object-top" />
              </div>
              <div data-scroll-zoom className="aspect-square h-full flex-shrink-0 overflow-hidden rounded-full">
                <img src={asset('images/hero-2.jpg')} alt="Recovery team member at laptop" className="h-full w-full object-cover" />
              </div>
              <div data-scroll-zoom className="h-full w-[175px] flex-shrink-0 overflow-hidden rounded-t-full sm:w-[320px] lg:w-[350px]">
                <img src={asset('images/hero-3.jpg')} alt="Recovery team member with tablet" className="h-full w-full object-cover object-top" />
              </div>
              <div className="h-full w-[55px] flex-shrink-0 bg-[#ff5a36] sm:w-[105px] lg:w-[115px]" />
              <div data-scroll-zoom className="h-full w-[220px] flex-shrink-0 overflow-hidden rounded-t-full sm:w-[410px] lg:w-[460px]">
                <img src={asset('images/team.jpg')} alt="Recovery team meeting" className="h-full w-full object-cover" />
              </div>
              <div className="h-full w-[105px] flex-shrink-0 rounded-r-full bg-[#8bd3c7] sm:w-[210px] lg:w-[230px]" />
              <div data-scroll-zoom className="aspect-square h-full flex-shrink-0 overflow-hidden rounded-full">
                <img src={asset('images/challenge.jpg')} alt="Recovery team professional" className="h-full w-full object-cover" />
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Hero text */}
      <section className="mx-auto max-w-[1240px] px-5 pb-20 pt-10 sm:px-8 sm:pb-28 sm:pt-16">
        <Tag>Recovery • Collection • Consultancy • Contact Point Verification</Tag>
        <h1 className="mt-4 max-w-[1020px] text-[42px] font-medium leading-[0.98] tracking-[-0.055em] sm:text-[64px] lg:text-[84px]">
          Trusted Recovery &amp; Collection Partner for Banks and Corporates Across Bangladesh
        </h1>
        <p className="mt-7 max-w-[640px] text-[15px] leading-7 text-black/75 sm:text-[17px]">
          Specialist recovery, collection, consultancy and field-support services — built on 12+ years of direct
          banking sector experience and powered by one secure workspace.
        </p>
        <div className="mt-8 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => scrollTo('pricing')}
            className="inline-flex items-center gap-2 rounded-full bg-black px-7 py-3.5 text-sm font-semibold text-white transition hover:bg-[#222]"
          >
            Request a Consultation
          </button>
          <button
            type="button"
            onClick={openAbout}
            className="rounded-full border border-black px-7 py-3.5 text-sm font-semibold text-black transition hover:bg-black hover:text-white"
          >
            Learn More
          </button>
        </div>
      </section>

      {/* Clients strip */}
      <section className="bg-black py-16 text-white sm:py-20">
        <div className="mx-auto max-w-[1200px] px-5 text-center sm:px-8">
          <Tag light>Our Client&apos;s</Tag>
          <h2 className="mx-auto mt-4 max-w-[720px] text-3xl font-medium leading-[1.05] tracking-[-0.045em] sm:text-5xl">
            Trusted by leading financial institutions
          </h2>
          <div className="relative mt-14 overflow-hidden">
            <div className="client-marquee flex w-max items-center">
              {[0, 1, 2].map((copy) => (
                <div key={copy} className="flex flex-shrink-0 items-center" aria-hidden={copy > 0}>
                  {CLIENT_NAMES.map((name) => (
                    <div key={name} className="flex flex-shrink-0 items-center">
                      <div className="flex items-center gap-2 px-8 text-lg font-bold tracking-tight text-white/45 sm:px-12 sm:text-2xl">
                        <span className="inline-block h-5 w-5 rounded-full border-[5px] border-white/40" />
                        <span>{name}</span>
                      </div>
                      <span className="h-8 w-px bg-white/30" />
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Facing challenges */}
      <section id="about" className="mx-auto max-w-[1200px] px-5 py-20 sm:px-8 sm:py-28">
        <div className="grid items-center gap-12 lg:grid-cols-2 lg:gap-20">
          <div>
            <Tag>Facing Challenges</Tag>
            <h2 className="mt-4 max-w-[560px] text-[38px] font-medium leading-[1.02] tracking-[-0.05em] sm:text-[56px] lg:text-[64px]">
              Overcoming These Key Barriers Starts Here Today
            </h2>
            <p className="mt-7 max-w-[540px] text-[15px] leading-7 text-black/75">
              Identify the barriers that stop your recovery team from reaching its full potential. Fixing them
              changes how your files, agents and collections move every day.
            </p>
            <ul className="mt-8 space-y-4">
              {[
                ['Scattered Files', 'Wasting valuable time searching for case details and follow-ups.'],
                ['No Field Visibility', 'Agents work in the field while managers lose track of visits.'],
                ['Weak Plan Control', 'Wrong access levels and delayed renewals stop the whole team.'],
              ].map(([title, text]) => (
                <li key={title} className="flex items-start gap-3.5 text-[15px]">
                  <span className="mt-0.5 flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full bg-black text-white">
                    <Check className="h-4 w-4" strokeWidth={3} />
                  </span>
                  <span className="leading-6">
                    <b className="font-semibold">{title}</b> — {text}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <div className="relative mx-auto w-full max-w-[520px] px-3 pt-8">
            <div data-scroll-zoom className="aspect-[4/5] overflow-hidden rounded-[26px]">
              <img
                src={asset('images/challenge.jpg')}
                alt="Professional working at a laptop"
                className="h-full w-full object-cover"
              />
            </div>
            <div className="absolute right-0 top-6 rotate-[16deg] rounded-full bg-[#ff5a36] px-7 py-4 text-sm font-semibold uppercase tracking-wide text-white shadow-lg sm:right-[-18px]">
              Missed Follow-ups
            </div>
            <div className="absolute right-2 top-[110px] rotate-[13deg] rounded-full bg-[#8bd3c7] px-7 py-4 text-sm font-semibold uppercase tracking-wide text-[#111] shadow-lg sm:right-[-28px]">
              No Live Tracking
            </div>
            <div className="absolute right-6 top-[196px] rotate-[12deg] rounded-full bg-[#4059ff] px-7 py-4 text-sm font-semibold uppercase tracking-wide text-white shadow-lg sm:right-[-12px]">
              Limited Control
            </div>
          </div>
        </div>
      </section>

      {/* Services */}
      <section id="services" className="mx-auto max-w-[1200px] px-5 pb-20 sm:px-8 sm:pb-28">
        <div className="text-center">
          <Tag>Our Service</Tag>
          <h2 className="mx-auto mt-4 max-w-[760px] text-[38px] font-medium leading-[1.02] tracking-[-0.05em] sm:text-[56px] lg:text-[64px]">
            Our Expert Services to Drive Growth
          </h2>
        </div>

        <div className="mt-12 grid gap-6 md:grid-cols-3">
          {SERVICES.map((service) => (
            <button
              key={service.slug}
              type="button"
              onClick={() => openService(service.slug)}
              data-scroll-zoom
              aria-label={`Open ${service.title}`}
              className="group relative block aspect-[4/5] w-full overflow-hidden rounded-[22px] bg-black text-left"
            >
              <img
                src={service.img}
                alt={service.title}
                className="absolute inset-0 h-full w-full object-cover"
              />
              <span className="absolute inset-0 bg-gradient-to-b from-black/35 via-black/10 to-black/85" />
              <span className="relative flex h-full flex-col justify-between p-6 sm:p-7">
                <span className="flex items-start justify-between gap-3">
                  <span className="max-w-[220px] text-xl font-semibold leading-tight text-white sm:text-[22px]">{service.title}</span>
                  <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full bg-white/20 text-white backdrop-blur-sm transition group-hover:bg-white group-hover:text-black">
                    <Plus className="h-5 w-5" />
                  </span>
                </span>
                <span className="block max-w-[250px] text-sm leading-6 text-white/90 sm:text-[15px]">{service.text}</span>
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* Two image statements — pinned scroll story */}
      <section ref={statementsRef} className="relative h-[230vh]">
        <div data-scroll-zoom className="sticky top-0 h-screen overflow-hidden">
          <img src={asset('images/team.jpg')} alt="" className="h-full w-full object-cover" />
          <div className="absolute inset-0 bg-black/35" />

          <div className="pointer-events-none absolute inset-0 flex items-center justify-center px-5 sm:px-8">
            <div
              ref={statementOneRef}
              className="max-w-[860px] text-center text-[28px] font-medium leading-[1.12] tracking-[-0.04em] text-white opacity-0 sm:text-[46px] lg:text-[58px]"
            >
              <h3>Expert advice to streamline operations and accelerate growth.</h3>
            </div>
          </div>

          <div className="pointer-events-none absolute inset-0 flex items-center justify-center px-5 sm:px-8">
            <div
              ref={statementTwoRef}
              className="max-w-[920px] text-center text-[28px] font-medium leading-[1.12] tracking-[-0.04em] text-white opacity-0 sm:text-[46px] lg:text-[58px]"
            >
              <h3>Tailored to your brand&apos;s needs &amp; designed to enhance your business</h3>
            </div>
          </div>
        </div>
      </section>

      {/* Approach — slides up over the pinned story */}
      <section className="relative z-10 -mt-10 rounded-t-[36px] bg-[#f7f5f2] pb-20 pt-16 sm:pb-28 sm:pt-24">
        <div className="mx-auto grid max-w-[1200px] gap-12 px-5 lg:grid-cols-[0.9fr_1.1fr] lg:gap-16 sm:px-8">
          <div>
            <Tag>Our Approach</Tag>
            <h2 className="mt-4 max-w-[480px] text-[38px] font-medium leading-[1.02] tracking-[-0.05em] sm:text-[56px] lg:text-[64px]">
              A Streamlined Process for Lasting Results
            </h2>
            <div className="mt-8 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => scrollTo('pricing')}
                className="rounded-full bg-black px-8 py-3.5 text-sm font-semibold text-white transition hover:bg-[#222]"
              >
                Let&apos;s Talk
              </button>
              <button
                type="button"
                onClick={() => scrollTo('services')}
                className="rounded-full border border-black px-8 py-3.5 text-sm font-semibold text-black transition hover:bg-black hover:text-white"
              >
                Learn More
              </button>
            </div>
          </div>

          <div className="space-y-5">
            {APPROACH.map((step) => (
              <div key={step.n} data-reveal className="reveal-up flex gap-5 rounded-[20px] bg-[#9c9c9c] p-6 sm:p-8">
                <span className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full bg-black text-sm font-bold text-white">
                  {step.n}
                </span>
                <div>
                  <h3 className="text-xl font-medium tracking-tight text-[#111] sm:text-[23px]">{step.title}</h3>
                  <p className="mt-2 max-w-[480px] text-sm leading-6 text-black/75 sm:text-[15px]">{step.text}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Who we are */}
      <section className="mx-auto max-w-[1200px] px-5 pb-20 pt-4 text-center sm:px-8 sm:pb-28">
        <div className="mx-auto max-w-[1200px] px-5 text-center sm:px-8">
          <Tag>Who We Are</Tag>
          <h2 className="mx-auto mt-4 max-w-[760px] text-[38px] font-medium leading-[1.02] tracking-[-0.05em] sm:text-[56px] lg:text-[64px]">
            Transforming Businesses with Expertise
          </h2>
          <div className="mt-12 grid gap-5 md:grid-cols-3">
            {[
              ['12+ Years', 'Banking Sector Experience'],
              ['3 Roles', 'Owner, Manager & Agent'],
              ['24/7', 'Live Team Visibility'],
            ].map(([big, small]) => (
              <div key={big} className="rounded-[20px] bg-black px-6 py-10 text-white">
                <div className="text-[46px] font-medium leading-none tracking-[-0.05em] sm:text-[58px]">{big}</div>
                <div className="mt-4 text-sm font-semibold sm:text-base">{small}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Industries */}
      <section className="bg-[#969696] py-20 sm:py-28">
        <div className="mx-auto max-w-[1200px] px-5 text-center sm:px-8">
          <Tag>Industries We Serve</Tag>
          <h2 className="mx-auto mt-4 max-w-[880px] text-[38px] font-medium leading-[1.02] tracking-[-0.05em] sm:text-[56px] lg:text-[64px]">
            Industry-Specific Expertise to Drive Your Success
          </h2>
          <div className="mx-auto mt-12 flex max-w-[1050px] flex-wrap items-center justify-center gap-3 sm:gap-4">
            {INDUSTRIES.map((item) => (
              <span
                key={item.label}
                className={`rounded-full px-6 py-3.5 text-sm font-semibold sm:px-8 sm:py-4 sm:text-base ${item.cls}`}
              >
                {item.label}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* Testimonials */}
      <section className="mx-auto max-w-[1200px] px-5 py-20 sm:px-8 sm:py-28">
        <div className="text-center">
          <Tag>Our Client&apos;s</Tag>
          <h2 className="mx-auto mt-4 max-w-[720px] text-[38px] font-medium leading-[1.02] tracking-[-0.05em] sm:text-[56px] lg:text-[64px]">
            Relied on by Companies Globally
          </h2>
        </div>

        <div className="mt-12 grid gap-6 lg:grid-cols-2">
          {TESTIMONIALS.map((item) => (
            <article key={item.quote} className="flex flex-col gap-6 rounded-[24px] bg-black p-5 text-white sm:flex-row sm:p-6">
              <div data-scroll-zoom className="h-[220px] w-full flex-shrink-0 overflow-hidden rounded-[18px] sm:h-auto sm:w-[220px]">
                <img src={item.img} alt="" className="h-full w-full object-cover" />
              </div>
              <div className="flex flex-1 flex-col justify-center py-2 sm:py-4">
                <div className="mb-6 flex h-12 w-12 items-center justify-center rounded-full bg-white text-[#ff5a36]">
                  <Quote className="h-6 w-6 fill-current" />
                </div>
                <p className="text-[15px] font-medium leading-7">“{item.quote}”</p>
                <p className="mt-6 text-sm text-white/75">— {item.by}</p>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* Case studies */}
      <section id="cases" className="mx-auto max-w-[1200px] px-5 pb-20 sm:px-8 sm:pb-28">
        <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-end">
          <div>
            <Tag>Case Study</Tag>
            <h2 className="mt-4 max-w-[660px] text-[38px] font-medium leading-[1.02] tracking-[-0.05em] sm:text-[56px] lg:text-[64px]">
              Client Success Through Our Solutions
            </h2>
          </div>
          <button
            type="button"
            onClick={() => scrollTo('services')}
            className="w-fit rounded-full border border-black px-8 py-3.5 text-sm font-semibold text-black transition hover:bg-black hover:text-white"
          >
            Explore All
          </button>
        </div>

        <div className="mt-12 grid gap-8 md:grid-cols-2">
          {[
            {
              img: asset('images/team.jpg'),
              tag: 'Recovery Ops',
              title: 'One Workspace for Files, Agents and Collections',
            },
            {
              img: asset('images/handshake.jpg'),
              tag: 'Plan Control',
              title: 'Automatic Expiry Lock for Every Company',
            },
          ].map((item) => (
            <article key={item.title}>
              <div data-scroll-zoom className="aspect-[4/3] overflow-hidden rounded-[22px]">
                <img src={item.img} alt={item.title} className="h-full w-full object-cover" />
              </div>
              <div className="mt-5">
                <Tag>{item.tag}</Tag>
                <h3 className="mt-3 max-w-[500px] text-[24px] font-medium leading-[1.15] tracking-[-0.035em] sm:text-[30px]">
                  {item.title}
                </h3>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* Pricing */}
      <section id="pricing" className="mx-auto max-w-[1200px] px-5 pb-20 sm:px-8 sm:pb-28">
        <div className="text-center">
          <Tag>Pricing</Tag>
          <h2 className="mx-auto mt-4 max-w-[860px] text-[38px] font-medium leading-[1.02] tracking-[-0.05em] sm:text-[56px] lg:text-[64px]">
            Choose the Plan That Matches Your Agency
          </h2>
          <p className="mx-auto mt-5 max-w-[650px] text-[15px] leading-7 text-black/70">
            Each self-serve plan starts when you activate it and auto-locks all users on its expiry date and time.
          </p>
        </div>

        <div className="mt-12 grid items-stretch gap-5 md:grid-cols-2 xl:grid-cols-4">
          {[...PLANS, CUSTOM_PLAN_CARD].map((plan) => {
            const isDark = !!plan.highlight;
            return (
              <div
                key={plan.id}
                className={`relative flex flex-col overflow-hidden rounded-[24px] border p-7 ${
                  isDark
                    ? 'border-black bg-black text-white'
                    : 'border-black/10 bg-white text-[#111]'
                }`}
              >
                {plan.highlight && (
                  <div className="absolute right-5 top-5 rounded-full bg-[#ff5a36] px-3 py-1 text-[10px] font-bold uppercase tracking-wide text-white">
                    Most popular
                  </div>
                )}
                <div className="text-lg font-semibold">{plan.name}</div>
                <div className="mt-4 flex flex-wrap items-baseline gap-2">
                  <span className="text-[34px] font-medium leading-none tracking-[-0.04em]">{plan.price}</span>
                  {plan.period && (
                    <span className={`text-sm ${isDark ? 'text-white/65' : 'text-black/55'}`}>{plan.period}</span>
                  )}
                </div>
                <p className={`mt-4 min-h-[48px] text-sm leading-6 ${isDark ? 'text-white/70' : 'text-black/65'}`}>
                  {plan.description}
                </p>
                <div className={`mt-5 border-y py-4 text-xs font-medium ${isDark ? 'border-white/15 text-white/75' : 'border-black/10 text-black/65'}`}>
                  {plan.expiryLabel}
                </div>
                <ul className="flex-1 space-y-3 py-6">
                  {plan.features.map((feature) => (
                    <li key={feature} className="flex items-start gap-2.5 text-sm">
                      <Check className={`mt-0.5 h-4 w-4 flex-shrink-0 ${isDark ? 'text-[#8bd3c7]' : 'text-[#4059ff]'}`} strokeWidth={2.5} />
                      <span className={isDark ? 'text-white/85' : 'text-black/80'}>{feature}</span>
                    </li>
                  ))}
                </ul>
                <button
                  type="button"
                  onClick={() => choosePlan(plan)}
                  className={`flex w-full items-center justify-center gap-2 rounded-full px-5 py-3.5 text-sm font-semibold transition ${
                    isDark
                      ? 'bg-[#ff5a36] text-white hover:bg-[#ff6d4d]'
                      : 'bg-black text-white hover:bg-[#222]'
                  }`}
                >
                  {plan.ctaLabel}
                  <ArrowUpRight className="h-4 w-4" />
                </button>
              </div>
            );
          })}
        </div>

        <p className="mx-auto mt-8 max-w-[760px] text-center text-sm leading-6 text-black/60">
          Paid self-serve plans can be paid online with SSLCommerz. After payment, you receive a one-time activation
          code. Supabase rules check the code and enforce the expiry date and time using server time.
        </p>
      </section>
      </>
      )}

      {/* Final CTA */}
      <section className="overflow-hidden bg-black py-20 text-white sm:py-24">
        <div className="mx-auto max-w-[1200px] px-5 text-center sm:px-8">
          <Tag light>Ready to Elevate?</Tag>
          <h2 className="mx-auto mt-4 max-w-[820px] text-[38px] font-medium leading-[1.02] tracking-[-0.05em] sm:text-[56px] lg:text-[68px]">
            Proceed Toward Your Next Achievement
          </h2>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => scrollTo('pricing')}
              className="rounded-full bg-[#2a2a2a] px-8 py-3.5 text-sm font-semibold text-white transition hover:bg-[#3a3a3a]"
            >
              Let&apos;s Talk
            </button>
            <button
              type="button"
              onClick={() => scrollTo('services')}
              className="rounded-full bg-white px-8 py-3.5 text-sm font-semibold text-black transition hover:bg-zinc-200"
            >
              Learn More
            </button>
          </div>
        </div>

        <div className="relative mt-14 flex h-[240px] items-end justify-center overflow-hidden sm:h-[330px]">
          <div className="absolute bottom-0 left-[-100px] h-[300px] w-[300px] rounded-full bg-[#8bd3c7] sm:left-[-60px] sm:h-[360px] sm:w-[360px]" />
          <div className="absolute bottom-0 left-[-100px] h-[300px] w-[300px] rounded-bl-full bg-[#2a2a2a] sm:left-[-60px] sm:h-[360px] sm:w-[360px]" />
          <div data-scroll-zoom className="relative z-10 h-[250px] w-[86vw] max-w-[600px] overflow-hidden rounded-full border-[10px] border-black sm:h-[310px]">
            <img src={asset('images/handshake.jpg')} alt="Business partnership handshake" className="h-full w-full object-cover" />
          </div>
          <div className="absolute right-[-30px] top-0 h-[200px] w-[300px] rounded-b-full bg-[#4059ff] sm:right-[8%] sm:h-[240px] sm:w-[360px]" />
          <div className="absolute bottom-0 right-[8%] h-[120px] w-[300px] rounded-t-full bg-[#ffd57e] sm:h-[150px] sm:w-[360px]" />
          <div className="absolute bottom-0 right-[-40px] h-[160px] w-[100px] bg-[#2a2a2a] sm:h-[200px] sm:w-[140px]" />
        </div>
      </section>

      {/* Footer */}
      <footer id="contact" className="overflow-hidden bg-[#f7f5f2] pt-16 sm:pt-20">
        <div className="mx-auto grid max-w-[1200px] gap-10 px-5 sm:px-8 md:grid-cols-2 lg:grid-cols-[1.5fr_0.7fr_0.7fr_1fr]">
          <div>
            <div className="text-sm font-semibold">Email Us</div>
            <a
              href="mailto:zisanurrahmanbd@gmail.com"
              className="mt-2 inline-block break-all text-2xl font-medium tracking-[-0.03em] underline decoration-2 underline-offset-4 sm:text-3xl"
            >
              zisanurrahmanbd@gmail.com
            </a>
            <p className="mt-5 text-sm text-black/60">© {new Date().getFullYear()} {brandName}. All rights reserved.</p>
            <p className="mt-3 text-sm text-black/70">Privacy Policy</p>
          </div>

          <div>
            <div className="text-sm font-semibold">Page</div>
            <ul className="mt-4 space-y-3 text-sm text-black/75">
              <li><a href="#top" className="hover:text-black">Home</a></li>
              <li><button type="button" onClick={() => scrollTo('services')} className="hover:text-black">Services</button></li>
              <li><button type="button" onClick={openAbout} className="hover:text-black">About Us</button></li>
              <li><button type="button" onClick={() => scrollTo('pricing')} className="hover:text-black">Pricing</button></li>
              <li><button type="button" onClick={() => scrollTo('contact')} className="hover:text-black">Contact</button></li>
              <li><button type="button" onClick={onSignIn} className="hover:text-black">Sign in</button></li>
            </ul>
          </div>

          <div>
            <div className="text-sm font-semibold">Social</div>
            <ul className="mt-4 space-y-3 text-sm text-black/75">
              <li>Facebook</li>
              <li>LinkedIn</li>
              <li>WhatsApp</li>
            </ul>
          </div>

          <div>
            <div className="text-sm font-semibold">Contact</div>
            <p className="mt-4 text-sm leading-7 text-black/75">
              Dhaka, Bangladesh<br />
              01608800026<br />
              zisanurrahmanbd@gmail.com
            </p>
          </div>
        </div>

        <div className="mt-14 overflow-hidden px-2 sm:mt-16">
          <div className="select-none whitespace-nowrap text-center text-[12.2vw] font-black uppercase leading-[0.78] tracking-[-0.075em] text-black">
            {brandName}
          </div>
        </div>
      </footer>

      <PlanCheckoutModal
        plan={checkoutPlan}
        isOpen={!!checkoutPlan}
        onClose={() => setCheckoutPlan(null)}
        onSignIn={onSignIn}
      />

      <PaymentResultModal onSignIn={onSignIn} />
    </div>
  );
};
