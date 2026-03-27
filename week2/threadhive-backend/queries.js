import mongoose from 'mongoose';
import dotenv from 'dotenv';

import User from "./models/User.js"
import Subreddit from './models/Subreddit.js';
import Thread from './models/Thread.js';


async function query1() {
    const user = await User.findOne({ email: 'diana@example.com' });
    console.log(user);
}

async function query2() {
    const subreddit = await Subreddit.findOne({ name: 'programming' });
    const threads = await Thread.find({ subreddit: subreddit._id });
    console.log(threads);
}

async function query3() {
    // Find Threads by user Ethan
    const ethan = await User.findOne({ name: 'Ethan' });
    const threads = await Thread.find({ author: ethan._id });
    console.log(threads);
}

async function query4() {
    // Find Users who posted threads
    const threads = await Thread.find().distinct('author');
    const users = await User.find({ _id: { $in: threads } });
    console.log(users);
}

async function query5() {
    // Find Threads with at least 2 upvotes
    const threads = await Thread.find({ upvotes: { $gte: 2 } });
    console.log(threads);
}

async function query6() {
    // Find Threads created after Jan 1, 2024
    const threads = await Thread.find({ createdAt: { $gt: new Date('2024-01-01') } });
    console.log(threads);
}

async function query7() {
    // Add a new thread
    const ethan = await User.findOne({ name: 'Ethan' });
    const subreddit = await Subreddit.findOne({ name: 'programming' });
    const newThread = await Thread.create({
        title: 'New Thread by Ethan',
        content: 'This is the content of the new thread.',
        author: ethan._id,
        subreddit: subreddit._id,
        upvotes: 0,
        downvotes: 0,
        voteCount: 0,
        createdAt: new Date(),
    });
    console.log(newThread);
}

async function query8() {
    // Update thread title
    const updated = await Thread.findOneAndUpdate(
        { title: 'New Thread by Ethan' },
        { title: 'Updated Thread Title' },
        { new: true }
    );
    console.log(updated);
}

async function query9() {
    // Delete threads by Ethan
    const ethan = await User.findOne({ name: 'Ethan' });
    const result = await Thread.deleteMany({ author: ethan._id });
    console.log(result);
}

async function query10() {
    // Delete subreddits and their threads
    const subreddit = await Subreddit.findOneAndDelete({ name: 'programming' });
    const result = await Thread.deleteMany({ subreddit: subreddit._id });
    console.log({ deletedSubreddit: subreddit, deletedThreads: result });
}

async function query11() {
    // Aggregate thread counts per user
    const counts = await Thread.aggregate([
        { $group: { _id: '$author', threadCount: { $sum: 1 } } },
        { $lookup: { from: 'users', localField: '_id', foreignField: '_id', as: 'user' } },
        { $unwind: '$user' },
        { $project: { _id: 0, name: '$user.name', threadCount: 1 } },
    ]);
    console.log(counts);
}

async function query12() {
    // Find top user by thread count
    const result = await Thread.aggregate([
        { $group: { _id: '$author', threadCount: { $sum: 1 } } },
        { $sort: { threadCount: -1 } },
        { $limit: 1 },
        { $lookup: { from: 'users', localField: '_id', foreignField: '_id', as: 'user' } },
        { $unwind: '$user' },
        { $project: { _id: 0, name: '$user.name', threadCount: 1 } },
    ]);
    console.log(result[0]);
}
 
async function runQueries() {
    // Uncomment the query you want to run
    await query1();
    await query2();
    await query3();
    await query5();
    await query6();
    await query7();
    await query8();
    await query9();
    await query10();
    await query11();
    await query12();
}

async function main() {
  try {
    dotenv.config();
    await mongoose.connect(process.env.MONGODB_URI);
    console.log("Connected to DB");
    await runQueries();
  } catch (err) {
    console.error("DB connection failed:", err);
  } finally {
    await mongoose.disconnect();
    console.log("Disconnected from DB");
  }
}

main();
