// Real NIAT partner-university data, scraped from https://www.niatindia.com/collabs
// on 2026-12-05. Names, cities and NIAT page URLs are verbatim from NIAT's own site.
// `state` / `language` are derived from the city. `niat_disclaimer` is quoted from
// NIAT's site and is the single most load-bearing fact for the parent objection
// this system exists to handle.
import scraped from './universities.scraped.json' with { type: 'json' };

const CITY_META = {
  Chennai: ['Tamil Nadu', 'ta'], Coimbatore: ['Tamil Nadu', 'ta'],
  Tirunelveli: ['Tamil Nadu', 'ta'], 'Chennai-Pondicherry': ['Tamil Nadu', 'ta'],
  Hyderabad: ['Telangana', 'te'], Guntur: ['Andhra Pradesh', 'te'],
  Vizianagaram: ['Andhra Pradesh', 'te'], Visakhapatnam: ['Andhra Pradesh', 'te'],
  Vijayawada: ['Andhra Pradesh', 'te'], Krishna: ['Andhra Pradesh', 'te'],
  Kadapa: ['Andhra Pradesh', 'te'], Anantapur: ['Andhra Pradesh', 'te'],
  Bengaluru: ['Karnataka', 'kn'], Mangalore: ['Karnataka', 'kn'],
  Pune: ['Maharashtra', 'mr'], Kolhapur: ['Maharashtra', 'mr'],
  Maharashtra: ['Maharashtra', 'mr'], Panipat: ['Haryana', 'hi'],
  Gurgaon: ['Haryana', 'hi'], Faridabad: ['Haryana', 'hi'],
  'Delhi Noida': ['Uttar Pradesh', 'hi'], Meerut: ['Uttar Pradesh', 'hi'],
  Lucknow: ['Uttar Pradesh', 'hi'], 'Mathura, UP': ['Uttar Pradesh', 'hi'],
  Jaipur: ['Rajasthan', 'hi'], Bhopal: ['Madhya Pradesh', 'hi'],
  Cuttack: ['Odisha', 'or'],
};

export const NIAT_DISCLAIMER =
  'NIAT is not a university or a degree-awarding body. NIAT is an upskilling initiative by NxtWave.';

export const universities = scraped.map((u) => {
  const [state, language] = CITY_META[u.city] || [null, 'en'];
  return { ...u, state, language, degree_awarded_by: u.name };
});

export function findUniversity(q) {
  if (!q) return null;
  const n = q.toLowerCase().trim();
  return (
    universities.find((u) => u.name.toLowerCase() === n) ||
    universities.find((u) => u.name.toLowerCase().includes(n) || n.includes(u.name.toLowerCase().split(' ')[0])) ||
    null
  );
}

export function universitiesNear({ district, state, language }) {
  return universities.filter(
    (u) => (district && u.city === district) || (state && u.state === state) || (language && u.language === language),
  );
}
