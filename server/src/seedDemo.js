// Adds sample villains, reports and incidents so your demo is not empty.
// Run AFTER "npm run db:init" and "npm run seed".   Usage: npm run seed:demo
require('dotenv').config();
const pool = require('./db');

const villains = [
  { name: 'Doctor Doom', aliases: ['Victor von Doom'], abilities: ['genius-level science', 'sorcery', 'powered armor'], affiliations: ['Latverian Government'], loc: 'Manhattan', status: 'Active', level: 'Critical', reason: 'Repeated large-scale attacks and advanced technology.' },
  { name: 'Mole Man', aliases: ['Harvey Elder'], abilities: ['commands underground monsters', 'tunnelling'], affiliations: ['Subterranea'], loc: 'Brooklyn', status: 'Active', level: 'High', reason: 'Monster attacks and structural collapses linked to tunnels.' },
  { name: 'Annihilus', aliases: [], abilities: ['cosmic control rod', 'flight', 'super strength'], affiliations: ['Negative Zone'], loc: 'Queens', status: 'Missing', level: 'Critical', reason: 'Extreme energy signatures and attempts to invade from another dimension.' },
  { name: 'Super-Skrull', aliases: ['Kl\'rt'], abilities: ['shapeshifting', 'fire power', 'super strength', 'stretching'], affiliations: ['Skrull Empire'], loc: 'Manhattan', status: 'Active', level: 'High', reason: 'Copies the powers of heroes, which makes him very versatile.' },
  { name: 'Puppet Master', aliases: ['Phillip Masters'], abilities: ['mind control via clay figures'], affiliations: [], loc: 'Bronx', status: 'Captured', level: 'Medium', reason: 'Controls people remotely but is dangerous only with his figures.' },
  { name: 'Mad Thinker', aliases: [], abilities: ['genius-level planning', 'android construction'], affiliations: ['Intelligence Syndicate'], loc: 'Queens', status: 'Unknown', level: 'Medium', reason: 'Builds powerful machines; whereabouts unknown.' },
  { name: 'Diablo', aliases: ['Esteban Corazon de Ablo'], abilities: ['alchemy', 'elemental manipulation'], affiliations: [], loc: 'Staten Island', status: 'Unknown', level: 'Low', reason: 'Limited recent activity and no confirmed attacks this year.' },
  { name: 'The Wizard', aliases: ['Frightful Four leader'], abilities: ['anti-gravity devices', 'advanced gadgets'], affiliations: ['Frightful Four'], loc: 'Brooklyn', status: 'Active', level: 'High', reason: 'Leads a team of villains and supplies them with weapons.' },
];

const reports = [
  [0, 'Sighting', 'Armoured figure seen hovering above the financial district at night.', 'Manhattan'],
  [0, 'Eyewitness', 'Witness describes green energy blasts hitting a power substation.', 'Manhattan'],
  [1, 'Sighting', 'Ground tremors and a large hole in the street near the subway line.', 'Brooklyn'],
  [1, 'Eyewitness', 'Resident heard digging noises beneath the building before it cracked.', 'Brooklyn'],
  [2, 'Sighting', 'Unexplained energy signature detected over the river.', 'Queens'],
  [3, 'Eyewitness', 'A person changed shape and shot fire at a police vehicle.', 'Manhattan'],
  [4, 'Sighting', 'Man with clay figures spotted in a crowded market.', 'Bronx'],
  [7, 'Sighting', 'Strange floating devices seen at a warehouse.', 'Brooklyn'],
];

const incidents = [
  { title: 'Substation Explosion', desc: 'Power substation destroyed, blackout across several blocks.', loc: 'Manhattan', villains: [0, 3] },
  { title: 'Subway Tunnel Collapse', desc: 'Section of the subway collapsed with monsters reported nearby.', loc: 'Brooklyn', villains: [1] },
  { title: 'Riverfront Energy Surge', desc: 'Unexplained energy surge damaged boats and bridges.', loc: 'Queens', villains: [2, 5] },
  { title: 'Warehouse Raid', desc: 'Stolen high-tech equipment found at an abandoned warehouse.', loc: 'Brooklyn', villains: [7, 1] },
];

(async () => {
  const client = await pool.connect();
  try {
    const existing = await client.query('SELECT COUNT(*)::int AS n FROM villains');
    if (existing.rows[0].n > 0) {
      console.log('Villains already exist, skipping demo data.');
      return;
    }
    const user = (await client.query('SELECT id FROM users ORDER BY id LIMIT 1')).rows[0];
    if (!user) throw new Error('No users found. Run "npm run seed" first.');

    await client.query('BEGIN');
    const ids = [];
    for (const v of villains) {
      const { rows } = await client.query(
        `INSERT INTO villains (name, aliases, abilities, affiliations, last_known_location, status, threat_level, threat_reason, created_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`,
        [v.name, v.aliases, v.abilities, v.affiliations, v.loc, v.status, v.level, v.reason, user.id]
      );
      ids.push(rows[0].id);
      await client.query('INSERT INTO threat_history (villain_id, level, reason, changed_by) VALUES ($1,$2,$3,$4)',
        [rows[0].id, v.level, v.reason, user.id]);
    }
    for (const [i, type, description, location] of reports) {
      await client.query('INSERT INTO reports (villain_id, type, description, location, created_by) VALUES ($1,$2,$3,$4,$5)',
        [ids[i], type, description, location, user.id]);
    }
    for (const inc of incidents) {
      const { rows } = await client.query(
        'INSERT INTO incidents (title, description, location, created_by) VALUES ($1,$2,$3,$4) RETURNING id',
        [inc.title, inc.desc, inc.loc, user.id]);
      for (const vi of inc.villains) {
        await client.query('INSERT INTO villain_incidents (villain_id, incident_id) VALUES ($1,$2)', [ids[vi], rows[0].id]);
      }
    }
    await client.query('COMMIT');
    console.log(`Demo data added: ${villains.length} villains, ${reports.length} reports, ${incidents.length} incidents.`);
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Demo seed failed:', err.message);
    process.exitCode = 1;
  } finally {
    client.release();
    await pool.end();
  }
})();
