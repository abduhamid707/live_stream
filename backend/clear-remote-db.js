const mongoose = require('mongoose');

async function clearRemoteDB() {
  try {
    console.log("Connecting to remote MongoDB at 158.220.100.58:27019...");
    await mongoose.connect('mongodb://158.220.100.58:27019/stream_mvp');
    console.log("Connected to remote DB");
    
    await mongoose.connection.db.dropDatabase();
    console.log("Database stream_mvp has been completely dropped (wiped to 0).");
    
    await mongoose.disconnect();
  } catch (err) {
    console.error("Failed to connect or clear DB:", err);
    process.exit(1);
  }
}

clearRemoteDB();
