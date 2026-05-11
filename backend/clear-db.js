const mongoose = require('mongoose');

async function clearBadStreams() {
  try {
    await mongoose.connect('mongodb://localhost:27019/stream_mvp');
    console.log("Connected to DB on port 27019");
    
    const collection = mongoose.connection.collection('livestreams');
    
    const result = await collection.deleteMany({ title: { $regex: /porno/i } });
    console.log(`Deleted ${result.deletedCount} bad streams from DB.`);
    
    const twelveHoursAgo = new Date(Date.now() - 12 * 60 * 60 * 1000);
    const updateResult = await collection.updateMany(
       { status: 'LIVE', startedAt: { $lt: twelveHoursAgo } },
       { $set: { status: 'ENDED', endedAt: new Date() } }
    );
    console.log(`Ended ${updateResult.modifiedCount} old stuck streams in DB.`);

    await mongoose.disconnect();
  } catch (err) {
    console.error(err);
    process.exit(1);
  }
}

clearBadStreams();
