const { RoomServiceClient } = require('livekit-server-sdk');

const livekitHost = 'https://shopla-hs1ye27s.livekit.cloud';
const apiKey = 'APIdwPdvKUL85Lp';
const apiSecret = 'VOabiKCE2Yv0B78ONV0qtBza6aQADFn8awe3hIFeGmI';

const roomService = new RoomServiceClient(livekitHost, apiKey, apiSecret);

async function deleteAllRooms() {
    try {
        console.log("Fetching LiveKit rooms...");
        const rooms = await roomService.listRooms();
        for (const r of rooms) {
            console.log(`Deleting LiveKit room: ${r.name}`);
            await roomService.deleteRoom(r.name);
        }
        console.log("All LiveKit rooms deleted.");
    } catch(err) {
        console.error("Error:", err);
    }
}
deleteAllRooms();
