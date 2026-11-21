// server/seed.js
// Inserts realistic sample users/reports so the UI is not empty on first run.
// Run it with: npm run seed

import 'dotenv/config';
import User from './models/User.js';
import Claim from './models/Claim.js';
import Item from './models/Item.js';
import { connectDB, disconnectDB } from './config/db.js';

/** Build a Date that is N days before today at 10:00 (never in the future). */
function daysAgo(numberOfDays) {
  const date = new Date();
  date.setDate(date.getDate() - numberOfDays);
  date.setHours(10, 0, 0, 0);
  return date;
}

const ADMIN_EMAIL = 'admin@campus.edu';

const sampleItems = [
  {
    type: 'lost',
    title: 'Black Sony WH-1000XM4 headphones',
    category: 'Electronics',
    description:
      'Black over-ear headphones with a small crack on the left ear cup. Likely left near the charging sockets.',
    location: 'Library - 2nd Floor Reading Hall',
    date: daysAgo(1)
  },
  {
    type: 'found',
    title: 'Blue steel water bottle',
    category: 'Other',
    description:
      'A blue stainless-steel bottle with a few stickers. Handed over to the library help desk this morning.',
    location: 'Gymnasium - Men’s changing room',
    date: daysAgo(2)
  },
  {
    type: 'lost',
    title: 'B.Tech student ID card',
    category: 'ID Cards',
    description:
      'ID card with the name A. Sharma and a photo in a blue uniform. Please return to the registrar office.',
    location: 'Registrar Office - Counter 3',
    date: daysAgo(3)
  },
  {
    type: 'found',
    title: 'Bundle of keys with red hostel tag',
    category: 'Keys',
    description:
      'Four keys on a red keyring with a small tag marked “Hostel A”. Found beside the main gate.',
    location: 'Hostel A - Main gate',
    date: daysAgo(4)
  },
  {
    type: 'lost',
    title: 'Halliday Resnick Physics textbook',
    category: 'Books',
    description:
      'Volume 1 with a green cover and handwritten notes on the first twenty pages. Name written inside.',
    location: 'Block C - Classroom 204',
    date: daysAgo(5)
  },
  {
    type: 'found',
    title: 'Grey SAI Robotics hoodie',
    category: 'Clothing',
    description:
      'Grey hoodie with “SAI Robotics” printed on the back. Size medium, washed and folded.',
    location: 'Central Cafeteria - Table 12',
    date: daysAgo(6)
  },
  {
    type: 'lost',
    title: 'Canvas tote bag with laptop',
    category: 'Bags',
    description:
      'Beige canvas bag containing a silver laptop and a black charger. Reward offered for safe return.',
    location: 'Administration Block - Lift lobby',
    date: daysAgo(7)
  },
  {
    type: 'found',
    title: 'White iPad charging cable',
    category: 'Electronics',
    description:
      'Short white USB-C to Lightning cable found plugged into a socket near the study lounge.',
    location: 'Wi-Fi Lounge - Window side',
    date: daysAgo(8)
  },
  {
    type: 'lost',
    title: 'Prescription glasses in hard case',
    category: 'Other',
    description:
      'Rectangular brown-frame glasses inside a black hard case. The right arm has a small piece of tape.',
    location: 'Auditorium - Row G',
    date: daysAgo(9)
  },
  {
    type: 'found',
    title: 'Casio fx-991EX calculator',
    category: 'Electronics',
    description:
      'Scientific calculator with a cracked cover. It was submitted after the mid-semester exam.',
    location: 'Exam Hall 1 - Front desk',
    date: daysAgo(10),
    status: 'claimed'
  },
  {
    type: 'lost',
    title: 'Hostel room key with blue tape',
    category: 'Keys',
    description:
      'Single brass key wrapped with blue tape. It is for a room in Hostel B, but the room number is unclear.',
    location: 'Hostel B - Mess area',
    date: daysAgo(12)
  },
  {
    type: 'found',
    title: 'DBMS notebook labelled M. Rao',
    category: 'Books',
    description:
      'A ruled notebook with DBMS notes and the name M. Rao on the cover. Keep safely with the CS office.',
    location: 'CS Department - Notice board',
    date: daysAgo(14),
    status: 'returned'
  }
];

try {
  await connectDB(process.env.MONGO_URI);

  const adminPassword = process.env.SEED_ADMIN_PASSWORD;
  if (!adminPassword) {
    throw new Error('SEED_ADMIN_PASSWORD is missing. Add it to .env before running npm run seed.');
  }

  // Clear old demo data so repeated seed runs stay predictable.
  await Claim.deleteMany({});
  await Item.deleteMany({});
  await User.deleteMany({});
  console.log('Cleared existing claims, items and users.');

  // User.js hashes these plain passwords automatically before saving.
  const admin = await User.create({
    name: 'Campus Admin',
    email: ADMIN_EMAIL,
    password: adminPassword,
    role: 'admin'
  });

  const students = await User.create([
    { name: 'Riya Sharma', email: 'riya@campus.edu', password: 'Student123!' },
    { name: 'Arjun Mehta', email: 'arjun@campus.edu', password: 'Student123!' }
  ]);

  // Spread sample reports across the seeded users so owner/admin checks can be tested.
  const owners = [admin._id, students[0]._id, students[1]._id];
  const itemsWithOwners = sampleItems.map((item, index) => ({
    ...item,
    reportedBy: owners[index % owners.length]
  }));

  await Item.insertMany(itemsWithOwners);
  console.log(`Inserted ${itemsWithOwners.length} sample items.`);
  console.log(`Seeded admin: ${ADMIN_EMAIL}, student: riya@campus.edu / Student123!`);
} catch (error) {
  console.error('Seeding failed:', error.message);
  process.exitCode = 1;
} finally {
  // Always try to close the connection, whether seeding worked or failed.
  if (process.env.MONGO_URI) {
    await disconnectDB();
  }
}
