import type { InspectionRecord, SeverityLevel } from '../types/api';

export const USD_EXCHANGE_RATE_INR = 85; // 1 USD = ₹85.00 reference conversion

export const COMPANY_CONTRACT_INFO = {
  projectName: 'RAAHRAKSHAK',
  projectTagline: 'Intelligent Infrastructure Monitoring · Detect. Analyse. Monitor. Protect.',
  companyName: 'RaahRakshak InfraTech Pvt. Ltd.',
  division: 'NHAI Empanelled AI Monitoring Division',
  contractNo: 'NHAI/RR-AI/2026-27/PKG-04',
  email: 'support@raahrakshak.in',
  phone: '+91 1800-120-4826',
  website: 'www.raahrakshak.in',
};

export interface ExpenseLineItem {
  id: string;
  group: 'Materials' | 'Wages' | 'Vehicle Rent' | 'Safety & QA';
  item: string;
  basis: string;
  costInr: number;
  costUsd: number;
  sharePercent: number;
}

export interface PhaseDurationItem {
  phase: string;
  hours: number;
  notes: string;
}

export interface DetailedRepairEstimate {
  priority: 'P1' | 'P2' | 'P3' | 'P4';
  decisionTitle: string;
  slaWindow: string;
  materialSpec: string;
  crewSpec: string;
  rationale: string;
  rawDetectionsCount: number;
  effectiveDefectUnits: number;
  materialsInr: number;
  wagesInr: number;
  vehicleRentInr: number;
  safetyQaInr: number;
  totalCostInr: number;
  totalCostUsd: number;
  exchangeRateInr: number;
  mobilizationHours: number;
  executionHours: number;
  curingHours: number;
  qaHours: number;
  totalRepairHours: number;
  estimatedDaysLabel: string;
  lineItems: ExpenseLineItem[];
  phaseSchedule: PhaseDurationItem[];
  costChartData: Array<{ category: string; inr: number; usd: number; color: string }>;
}

const CATEGORY_UNIT_COST_INR: Record<string, number> = {
  Pothole: 18500,
  'D40 — Pothole': 18500,
  'Alligator Crack': 34000,
  'D20 — Alligator Crack': 34000,
  'Edge Break': 26000,
  'Manhole Subsidence': 29500,
  'Surface Ravelling': 21000,
  'Transverse Crack': 13500,
  'D10 — Transverse Crack': 13500,
  'Longitudinal Crack': 12000,
  'D00 — Longitudinal Crack': 12000,
};

const SEVERITY_COST_MULTIPLIER: Record<SeverityLevel, number> = {
  Low: 1.0,
  Medium: 1.35,
  High: 1.75,
  Critical: 2.25,
};

const SEVERITY_BASE_HOURS: Record<SeverityLevel, { mob: number; perUnit: number; cure: number; qa: number }> = {
  Low: { mob: 1.5, perUnit: 1.0, cure: 1.0, qa: 0.5 },
  Medium: { mob: 2.0, perUnit: 1.8, cure: 2.5, qa: 1.0 },
  High: { mob: 2.5, perUnit: 2.8, cure: 4.0, qa: 1.5 },
  Critical: { mob: 1.5, perUnit: 3.6, cure: 6.0, qa: 2.0 },
};

export function inrToUsd(amountInr: number): number {
  return Number((amountInr / USD_EXCHANGE_RATE_INR).toFixed(2));
}

export function formatInr(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatUsd(amountUsd: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amountUsd);
}

function roundToHundred(val: number): number {
  return Math.max(500, Math.round(val / 100) * 100);
}

/**
 * Generates an itemized AI engineering repair decision, duration forecast,
 * and dual-currency (INR + USD) expenditure ledger covering Materials, Wages,
 * Vehicle/Machinery Rent, and Traffic Safety & QA.
 */
export function buildDetailedRepairEstimate(rec: InspectionRecord): DetailedRepairEstimate {
  const rawDetectionsCount = Math.max(1, rec.total_detections || 1);
  // Video surveys sample multiple consecutive frames of the same road distress;
  // normalize repeated frame observations into distinct repair zones for realistic budgeting.
  const effectiveDefectUnits =
    rec.media_type === 'video' && rawDetectionsCount > 8
      ? Math.max(3, Math.round(Math.sqrt(rawDetectionsCount) * 1.4))
      : rawDetectionsCount;

  const baseUnit = CATEGORY_UNIT_COST_INR[rec.primary_category] ?? 18500;
  const mult = SEVERITY_COST_MULTIPLIER[rec.severity] ?? 1.25;
  const baseWorkInr = baseUnit * effectiveDefectUnits * mult;

  // Materials (Hot-mix / DBM, Polymer Emulsion Tack Coat, Aggregate Sub-base)
  const asphaltMixInr = roundToHundred(baseWorkInr * 0.36);
  const emulsionCoatInr = roundToHundred(baseWorkInr * 0.10);
  const aggregateBaseInr = roundToHundred(baseWorkInr * 0.08);
  const materialsInr = asphaltMixInr + emulsionCoatInr + aggregateBaseInr;

  // Labor & Crew Wages (Paving Crew, Traffic Marshals, Civil Engineer)
  const crewWagesInr = roundToHundred(baseWorkInr * 0.13);
  const supervisorMarshalWagesInr = roundToHundred(baseWorkInr * 0.07);
  const wagesInr = crewWagesInr + supervisorMarshalWagesInr;

  // Vehicle & Machinery Rent (Roller, Mini-Miller, Hot-Mix Tipper Truck)
  const rollerMillingRentInr = roundToHundred(baseWorkInr * 0.11);
  const tipperTransportRentInr = roundToHundred(baseWorkInr * 0.08);
  const vehicleRentInr = rollerMillingRentInr + tipperTransportRentInr;

  // Safety, Barricading & QA Testing
  const trafficSafetyBase =
    rec.severity === 'Critical'
      ? 18000
      : rec.severity === 'High'
        ? 12000
        : rec.severity === 'Medium'
          ? 7000
          : 3500;
  const qaCoreTestInr = roundToHundred(baseWorkInr * 0.05);
  const safetyQaInr = trafficSafetyBase + qaCoreTestInr;

  const totalCostInr = materialsInr + wagesInr + vehicleRentInr + safetyQaInr;
  const totalCostUsd = inrToUsd(totalCostInr);

  const share = (val: number) => Number(((val / Math.max(1, totalCostInr)) * 100).toFixed(1));

  const hrsCfg = SEVERITY_BASE_HOURS[rec.severity];
  const mobilizationHours = hrsCfg.mob;
  const executionHours = Number((effectiveDefectUnits * hrsCfg.perUnit).toFixed(1));
  const curingHours = hrsCfg.cure;
  const qaHours = hrsCfg.qa;
  const totalRepairHours = Number(
    (mobilizationHours + executionHours + curingHours + qaHours).toFixed(1)
  );
  const shiftDays = Math.max(1, Math.ceil(totalRepairHours / 8));
  const estimatedDaysLabel =
    totalRepairHours <= 8
      ? `${totalRepairHours} hrs (1 Work Shift)`
      : `${totalRepairHours} hrs (~${shiftDays} Days @ 8 hr/day)`;

  const lineItems: ExpenseLineItem[] = [
    {
      id: 'MAT-01',
      group: 'Materials',
      item: 'Bituminous Concrete / Dense Bituminous Macadam (DBM)',
      basis: `${effectiveDefectUnits} repair zone(s) hot-mix fill`,
      costInr: asphaltMixInr,
      costUsd: inrToUsd(asphaltMixInr),
      sharePercent: share(asphaltMixInr),
    },
    {
      id: 'MAT-02',
      group: 'Materials',
      item: 'Polymer-Modified Bitumen Emulsion Tack Coat & Sealant',
      basis: 'Edge waterproofing & bonding layer',
      costInr: emulsionCoatInr,
      costUsd: inrToUsd(emulsionCoatInr),
      sharePercent: share(emulsionCoatInr),
    },
    {
      id: 'MAT-03',
      group: 'Materials',
      item: 'Graded Crushed Aggregate Sub-Base (GSB/WMM)',
      basis: 'Sub-base compaction & leveling fill',
      costInr: aggregateBaseInr,
      costUsd: inrToUsd(aggregateBaseInr),
      sharePercent: share(aggregateBaseInr),
    },
    {
      id: 'WAG-01',
      group: 'Wages',
      item: 'Skilled Paving Technicians & Road Gang Crew Wages',
      basis: `${Math.max(1, shiftDays)} day(s) × 6–8 operators`,
      costInr: crewWagesInr,
      costUsd: inrToUsd(crewWagesInr),
      sharePercent: share(crewWagesInr),
    },
    {
      id: 'WAG-02',
      group: 'Wages',
      item: 'Site Civil Supervisor & Certified Traffic Marshals',
      basis: 'Corridor safety & work-zone supervision',
      costInr: supervisorMarshalWagesInr,
      costUsd: inrToUsd(supervisorMarshalWagesInr),
      sharePercent: share(supervisorMarshalWagesInr),
    },
    {
      id: 'VEH-01',
      group: 'Vehicle Rent',
      item: 'Tandem Vibratory Roller & Cold Milling Unit Rental',
      basis: 'Surface cutting, scarification & compaction',
      costInr: rollerMillingRentInr,
      costUsd: inrToUsd(rollerMillingRentInr),
      sharePercent: share(rollerMillingRentInr),
    },
    {
      id: 'VEH-02',
      group: 'Vehicle Rent',
      item: 'Insulated Hot-Mix Carrier & Dump Tipper Vehicle Rent',
      basis: 'Haulage, debris disposal & fuel surcharge',
      costInr: tipperTransportRentInr,
      costUsd: inrToUsd(tipperTransportRentInr),
      sharePercent: share(tipperTransportRentInr),
    },
    {
      id: 'SAF-01',
      group: 'Safety & QA',
      item: 'Lane Barricading, Reflective Signage & Flashers',
      basis: 'IRC:SP:55 corridor diversion compliance',
      costInr: trafficSafetyBase,
      costUsd: inrToUsd(trafficSafetyBase),
      sharePercent: share(trafficSafetyBase),
    },
    {
      id: 'SAF-02',
      group: 'Safety & QA',
      item: 'Compaction Density QA Check & Post-Repair Audit',
      basis: 'Field verification & documentation',
      costInr: qaCoreTestInr,
      costUsd: inrToUsd(qaCoreTestInr),
      sharePercent: share(qaCoreTestInr),
    },
  ];

  const phaseSchedule: PhaseDurationItem[] = [
    {
      phase: 'Mobilization & Barricading',
      hours: mobilizationHours,
      notes: 'Diversion signage, crew deployment & milling setup',
    },
    {
      phase: 'Excavation & Patch/Overlay',
      hours: executionHours,
      notes: `Base preparation & asphalt laying (${effectiveDefectUnits} zones)`,
    },
    {
      phase: 'Compaction & Thermal Curing',
      hours: curingHours,
      notes: 'Vibratory rolling & surface cooling before traffic release',
    },
    {
      phase: 'QA Testing & Re-Opening',
      hours: qaHours,
      notes: 'Ride-quality audit & lane reopening clearance',
    },
  ];

  const costChartData = [
    { category: 'Materials', inr: materialsInr, usd: inrToUsd(materialsInr), color: '#0D99FF' },
    { category: 'Crew Wages', inr: wagesInr, usd: inrToUsd(wagesInr), color: '#5551FF' },
    { category: 'Vehicle Rent', inr: vehicleRentInr, usd: inrToUsd(vehicleRentInr), color: '#EA580C' },
    { category: 'Safety & QA', inr: safetyQaInr, usd: inrToUsd(safetyQaInr), color: '#0E7A4B' },
  ];

  const pctConf = Math.round((rec.confidence || 0) * 100);

  if (rec.severity === 'Critical') {
    return {
      priority: 'P1',
      decisionTitle: 'Immediate Lane Closure & Full-Depth Reconstruction',
      slaWindow: 'Dispatch within 6 hours',
      materialSpec: 'Polymer-Modified Bituminous Concrete + Rapid-Set Tack Coat',
      crewSpec: '8-Person Emergency Milling & Paving Unit + Traffic Marshals',
      rationale: `${rawDetectionsCount} AI-flagged ${rec.primary_category.toLowerCase()} observations (${effectiveDefectUnits} distinct structural zone(s), mean confidence ${pctConf}%) present severe axle-impact and water-ingress risks. Immediate sub-base excavation and full-depth compacted reconstruction recommended.`,
      rawDetectionsCount,
      effectiveDefectUnits,
      materialsInr,
      wagesInr,
      vehicleRentInr,
      safetyQaInr,
      totalCostInr,
      totalCostUsd,
      exchangeRateInr: USD_EXCHANGE_RATE_INR,
      mobilizationHours,
      executionHours,
      curingHours,
      qaHours,
      totalRepairHours,
      estimatedDaysLabel,
      lineItems,
      phaseSchedule,
      costChartData,
    };
  }

  if (rec.severity === 'High') {
    return {
      priority: 'P2',
      decisionTitle: 'Priority Cold Milling & Hot-Mix Asphalt Overlay',
      slaWindow: 'Dispatch within 48 hours',
      materialSpec: 'Dense Bituminous Macadam (DBM) + Hot-Mix Overlay',
      crewSpec: '6-Person Paving Crew + Mini-Milling Machine + Tandem Roller',
      rationale: `High-priority ${rec.primary_category.toLowerCase()} distress across ${effectiveDefectUnits} corridor zone(s) (${pctConf}% confidence) indicates advanced wearing-course fatigue. Mill 50mm surface course and lay dense bituminous overlay prior to traffic expansion.`,
      rawDetectionsCount,
      effectiveDefectUnits,
      materialsInr,
      wagesInr,
      vehicleRentInr,
      safetyQaInr,
      totalCostInr,
      totalCostUsd,
      exchangeRateInr: USD_EXCHANGE_RATE_INR,
      mobilizationHours,
      executionHours,
      curingHours,
      qaHours,
      totalRepairHours,
      estimatedDaysLabel,
      lineItems,
      phaseSchedule,
      costChartData,
    };
  }

  if (rec.severity === 'Medium') {
    return {
      priority: 'P3',
      decisionTitle: 'Scheduled Crack Sealing & Semi-Dense Resurfacing',
      slaWindow: 'Schedule within 7 days',
      materialSpec: 'Rubberized Bitumen Crack Sealant + Patching Cold-Mix',
      crewSpec: '4-Person Preventive Maintenance Unit + Plate Compactor',
      rationale: `Moderate ${rec.primary_category.toLowerCase()} pattern (${effectiveDefectUnits} zone(s), ${pctConf}% confidence) can be arrested with timely polymer crack sealing and localized cold-mix patching before escalating into potholes.`,
      rawDetectionsCount,
      effectiveDefectUnits,
      materialsInr,
      wagesInr,
      vehicleRentInr,
      safetyQaInr,
      totalCostInr,
      totalCostUsd,
      exchangeRateInr: USD_EXCHANGE_RATE_INR,
      mobilizationHours,
      executionHours,
      curingHours,
      qaHours,
      totalRepairHours,
      estimatedDaysLabel,
      lineItems,
      phaseSchedule,
      costChartData,
    };
  }

  return {
    priority: 'P4',
    decisionTitle: 'Preventive Surface Slurry Seal & Routine Monitoring',
    slaWindow: 'Next 14–30 day maintenance cycle',
    materialSpec: 'Micro-Surfacing Slurry Emulsion + Polymer Sealer',
    crewSpec: '3-Person Mobile Sealing Crew',
    rationale: `Low-severity surface anomaly (${pctConf}% confidence). Apply preventive slurry seal coat and keep under routine patrol schedule.`,
    rawDetectionsCount,
    effectiveDefectUnits,
    materialsInr,
    wagesInr,
    vehicleRentInr,
    safetyQaInr,
    totalCostInr,
    totalCostUsd,
    exchangeRateInr: USD_EXCHANGE_RATE_INR,
    mobilizationHours,
    executionHours,
    curingHours,
    qaHours,
    totalRepairHours,
    estimatedDaysLabel,
    lineItems,
    phaseSchedule,
    costChartData,
  };
}
