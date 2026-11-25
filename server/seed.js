// server/seed.js
// Inserts realistic demo users, reports and claims so every dashboard has data.
// Run it with: npm run seed

import 'dotenv/config';
import User from './models/User.js';
import Claim from './models/Claim.js';
import Item from './models/Item.js';
import { connectDB, disconnectDB } from './config/db.js';

/**
 * Build a Date that is N days before today at the given hour.
 * The clamp keeps "today" values from ever being in the future.
 */
function daysAgo(numberOfDays, hour = 10) {
  const date = new Date();
  date.setDate(date.getDate() - numberOfDays);
  date.setHours(hour, 0, 0, 0);
  return date > new Date() ? new Date() : date;
}

const ADMIN_EMAIL = 'admin@campus.edu';
const STUDENT_PASSWORD = 'Student123!';

// Two reports per day for the last 14 days gives the charts a useful spread.
const sampleItems = [
  { day: 0, type: 'lost', title: 'Black Sony headphones', category: 'Electronics', description: 'Black over-ear headphones with a small crack on the left ear cup.', location: 'Library - 2nd Floor', status: 'open' },
  { day: 0, type: 'found', title: 'Blue steel water bottle', category: 'Other', description: 'Blue bottle with stickers, handed over to the library help desk.', location: 'Library Help Desk', status: 'claimed' },
  { day: 1, type: 'lost', title: 'B.Tech student ID card', category: 'ID Cards', description: 'ID card with a blue uniform photo. Please return to the registrar.', location: 'Registrar Office', status: 'open' },
  { day: 1, type: 'found', title: 'Keys with red hostel tag', category: 'Keys', description: 'Four keys on a red ring with a tag marked Hostel A.', location: 'Main Gate', status: 'open' },
  { day: 2, type: 'lost', title: 'Halliday physics textbook', category: 'Books', description: 'Green cover with handwritten notes on the first twenty pages.', location: 'Block C - 204', status: 'open' },
  { day: 2, type: 'found', title: 'Grey Robotics hoodie', category: 'Clothing', description: 'Grey hoodie with SAI Robotics printed on the back, size medium.', location: 'Central Cafeteria', status: 'open' },
  { day: 3, type: 'lost', title: 'Canvas tote bag with laptop', category: 'Bags', description: 'Beige bag containing a silver laptop and a black charger.', location: 'Administration Block', status: 'claimed' },
  { day: 3, type: 'found', title: 'White iPad charging cable', category: 'Electronics', description: 'Short white USB-C to Lightning cable found near the study lounge.', location: 'Wi-Fi Lounge', status: 'open' },
  { day: 4, type: 'lost', title: 'Prescription glasses', category: 'Other', description: 'Brown-frame glasses in a black hard case with tape on one arm.', location: 'Auditorium - Row G', status: 'open' },
  { day: 4, type: 'found', title: 'Casio scientific calculator', category: 'Electronics', description: 'Calculator with a cracked cover submitted after the mid-semester exam.', location: 'Exam Hall 1', status: 'returned' },
  { day: 5, type: 'lost', title: 'Hostel room key', category: 'Keys', description: 'Single brass key wrapped with blue tape, room number unclear.', location: 'Hostel B Mess', status: 'open' },
  { day: 5, type: 'found', title: 'DBMS notebook', category: 'Books', description: 'Ruled notebook with DBMS notes and the name M. Rao on the cover.', location: 'CS Department', status: 'returned' },
  { day: 6, type: 'lost', title: 'Silver power bank', category: 'Electronics', description: 'Small silver power bank with a scratched corner and campus sticker.', location: 'Library - Ground Floor', status: 'open' },
  { day: 6, type: 'found', title: 'Black lunch bag', category: 'Bags', description: 'Insulated black lunch bag with a blue strap and a small fork inside.', location: 'Cafeteria - Table 4', status: 'claimed' },
  { day: 7, type: 'lost', title: 'Navy blue hoodie', category: 'Clothing', description: 'Navy hoodie with a torn pocket and a white drawstring.', location: 'Sports Ground', status: 'open' },
  { day: 7, type: 'found', title: 'Folded green umbrella', category: 'Other', description: 'Green umbrella with a broken tip found near the library entrance.', location: 'Library Entrance', status: 'open' },
  { day: 8, type: 'lost', title: 'Organic Chemistry notes', category: 'Books', description: 'Folder of handwritten notes with coloured diagrams and page numbers.', location: 'Block A - Lab 2', status: 'open' },
  { day: 8, type: 'found', title: 'Library membership card', category: 'ID Cards', description: 'Membership card found inside a book returned to the issue counter.', location: 'Library Issue Counter', status: 'claimed' },
  { day: 9, type: 'lost', title: 'Wired optical mouse', category: 'Electronics', description: 'Black wired mouse with a white sticker on the underside.', location: 'Computer Lab 3', status: 'open' },
  { day: 9, type: 'found', title: 'Keyring with football charm', category: 'Keys', description: 'Two keys with a small football keychain and a red thread.', location: 'Gymnasium', status: 'open' },
  { day: 10, type: 'lost', title: 'Blue backpack', category: 'Bags', description: 'Blue backpack with a torn side pocket and a green water bottle inside.', location: 'Bus Stand', status: 'returned' },
  { day: 10, type: 'found', title: 'Metal water bottle cap', category: 'Other', description: 'Silver bottle cap engraved with initials, found near the fountain.', location: 'Central Plaza', status: 'open' },
  { day: 11, type: 'lost', title: 'Alumni guest pass', category: 'ID Cards', description: 'Temporary visitor pass with a photo and a printed date.', location: 'Admin Block Gate', status: 'open' },
  { day: 11, type: 'found', title: 'Four-port USB hub', category: 'Electronics', description: 'Small black USB hub with one port covered by tape.', location: 'Exam Hall 2', status: 'open' },
  { day: 12, type: 'lost', title: 'Red woollen scarf', category: 'Clothing', description: 'Red scarf with frayed ends and a small trademark label.', location: 'Auditorium Foyer', status: 'returned' },
  { day: 12, type: 'found', title: 'Engineering drawing book', category: 'Books', description: 'Large drawing book with pencil sketches and a name on the first page.', location: 'Drawing Hall', status: 'claimed' },
  { day: 13, type: 'lost', title: 'Hard spectacle case', category: 'Other', description: 'Black hard case with a small scratch on the lid and no glasses inside.', location: 'Wi-Fi Lounge', status: 'open' },
  { day: 13, type: 'found', title: 'Canvas pencil pouch', category: 'Bags', description: 'Grey zip pouch with pencils and a calculator inside.', location: 'Library - 3rd Floor', status: 'open' }
];

// offset is added to the item owner's index so a user never claims their own report.
const claimPlans = [
  { item: 0, offset: 1, status: 'pending' },
  { item: 1, offset: 2, status: 'approved' },
  { item: 2, offset: 1, status: 'pending' },
  { item: 3, offset: 2, status: 'rejected' },
  { item: 4, offset: 3, status: 'pending' },
  { item: 5, offset: 1, status: 'rejected' },
  { item: 6, offset: 1, status: 'approved' },
  { item: 7, offset: 2, status: 'pending' },
  { item: 8, offset: 1, status: 'pending' },
  { item: 9, offset: 2, status: 'approved' },
  { item: 10, offset: 3, status: 'pending' },
  { item: 11, offset: 1, status: 'approved' },
  { item: 12, offset: 2, status: 'pending' },
  { item: 13, offset: 1, status: 'approved' },
  { item: 14, offset: 3, status: 'pending' },
  { item: 15, offset: 2, status: 'rejected' },
  { item: 16, offset: 1, status: 'pending' },
  { item: 17, offset: 2, status: 'approved' },
  { item: 18, offset: 3, status: 'pending' },
  { item: 19, offset: 1, status: 'pending' },
  { item: 20, offset: 2, status: 'approved' },
  { item: 21, offset: 3, status: 'pending' },
  { item: 22, offset: 1, status: 'pending' },
  { item: 23, offset: 2, status: 'pending' },
  { item: 24, offset: 3, status: 'approved' },
  { item: 25, offset: 1, status: 'approved' },
  { item: 26, offset: 2, status: 'pending' },
  { item: 27, offset: 3, status: 'pending' }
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
    { name: 'Riya Sharma', email: 'riya@campus.edu', password: STUDENT_PASSWORD },
    { name: 'Arjun Mehta', email: 'arjun@campus.edu', password: STUDENT_PASSWORD },
    { name: 'Kavya Iyer', email: 'kavya@campus.edu', password: STUDENT_PASSWORD },
    { name: 'Manav Rao', email: 'manav@campus.edu', password: STUDENT_PASSWORD },
    { name: 'Neha Gupta', email: 'neha@campus.edu', password: STUDENT_PASSWORD }
  ]);

  // Keep ownerIndex only during seeding; it is not a database field.
  const itemsWithOwners = sampleItems.map((item, index) => {
    const ownerIndex = index % students.length;
    const { day, ...rest } = item;
    return {
      ...rest,
      date: daysAgo(day, 9),
      createdAt: daysAgo(day, 8 + (index % 3)),
      reportedBy: students[ownerIndex]._id,
      ownerIndex
    };
  });

  const createdItems = await Item.insertMany(
    itemsWithOwners.map(({ ownerIndex, ...item }) => item)
  );
  console.log(`Inserted ${createdItems.length} sample items.`);

  // Claims are created explicitly so claim charts and the review queue are not empty.
  const claims = claimPlans.map((plan) => {
    const source = itemsWithOwners[plan.item];
    const item = createdItems[plan.item];
    const ownerIndex = source.ownerIndex;
    const claimant = students[(ownerIndex + plan.offset) % students.length];
    const createdAt = daysAgo(source.day, 11);
    const reviewed = plan.status !== 'pending';

    return {
      item: item._id,
      claimant: claimant._id,
      message: `I recognise the ${item.title.toLowerCase()} by its markings and can describe where it was lost.`,
      status: plan.status,
      reviewedBy: reviewed ? admin._id : null,
      reviewedAt: reviewed ? daysAgo(source.day, 14) : null,
      createdAt
    };
  });

  await Claim.insertMany(claims);
  console.log(`Inserted ${claims.length} sample claims across the last 14 days.`);
  console.log(`Seeded admin: ${ADMIN_EMAIL}, students: ${students.map((user) => user.email).join(', ')}`);
  console.log(`Student password for all demo students: ${STUDENT_PASSWORD}`);
} catch (error) {
  console.error('Seeding failed:', error.message);
  process.exitCode = 1;
} finally {
  // Always try to close the connection, whether seeding worked or failed.
  if (process.env.MONGO_URI) {
    await disconnectDB();
  }
}
