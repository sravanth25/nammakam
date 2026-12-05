// Objection taxonomy derived from the Layer 1 audit, not from generic edtech lists.
// Each one is a thing a NIAT parent can actually say, and each maps to evidence
// the system can retrieve rather than marketing copy.
export const OBJECTIONS = {
  degree_legitimacy: {
    label: 'Which university, and is the degree real?',
    why: "NIAT awards no degree; the host university does. The parent has usually never heard of it.",
  },
  placement_proof: {
    label: 'No graduates yet — will my child actually get a job?',
    why: 'NIAT launched May 2024, so no cohort has graduated. Published packages come from other NxtWave programs.',
  },
  fee_affordability: {
    label: 'The fee is too high / how do we fund it?',
    why: 'Multi-lakh four-year commitment, often the largest discretionary purchase the family will make.',
  },
  vs_traditional_college: {
    label: 'Why not a normal B.Tech from a known college?',
    why: 'Parent is comparing against a familiar, socially legible option they can explain to relatives.',
  },
  distance_safety: {
    label: 'It is far from home / hostel and safety worries',
    why: 'Routed campus is frequently in another district or state from the family.',
  },
  child_capability: {
    label: 'Can my child cope with this pace?',
    why: 'Project-based, English-medium, self-driven format is unlike the exam-prep schooling they know.',
  },
};
export const OBJECTION_KEYS = Object.keys(OBJECTIONS);
