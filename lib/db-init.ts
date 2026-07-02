// Initialise DB and seeds once at server startup
import '@/db/client'
import { runSeeds } from '@/db/seeds'

let initialised = false
export function ensureInit() {
  if (initialised) return
  initialised = true
  runSeeds()
}
