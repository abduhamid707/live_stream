const { RoomServiceClient } = require('livekit-server-sdk');

const livekitHost = 'https://shopla-live-0rxcxzz9.livekit.cloud';
const apiKey = 'devkey';
const apiSecret = 'supersecret12345';

const roomService = new RoomServiceClient(livekitHost, apiKey, apiSecret);

async function deleteRooms() {
    try {
        console.log("Fetching rooms...");
        const rooms = await roomService.listRooms();
        console.log("Active rooms:", rooms.map(r => r.name));
        
        let deleted = false;
        for (const r of rooms) {
            if (r.name.toLowerCase().includes('porno') || r.name === 'porno hub') {
                console.log(`Deleting room: ${r.name}`);
                await roomService.deleteRoom(r.name);
                console.log(`Room ${r.name} deleted successfully.`);
                deleted = true;
            }
        }
        if (!deleted) {
            console.log("No matching rooms found to delete.");
        }
    } catch(err) {
        console.error("Error:", err);
    }
}
deleteRooms();
