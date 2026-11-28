import { createRoomStore } from '../services/room-store'
import { RoomManager } from '../services/rooms'

let manager: RoomManager | undefined

/** The realtime rooms of this process (one per open board). */
export function useCanvasRooms(): RoomManager {
  manager ??= new RoomManager(createRoomStore(useDb), {
    log: (level, event, fields) => logger[level](event, fields),
  })
  return manager
}
