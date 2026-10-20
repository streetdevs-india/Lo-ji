import { createRequire } from 'node:module'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const { MongoClient } = require(join(root, 'node_modules', 'mongodb'))
const { config } = require(join(root, 'node_modules', 'dotenv'))
config({ path: join(root, '.env') })

const uri = process.env.MONGODB_URI
const dbName = process.env.MONGODB_DB || 'loji'
if (!uri) throw new Error('MONGODB_URI required')

const FLOAT_FIELDS = {
  outlets: ['latitude', 'longitude'],
  coupons: ['discountValue'],
  redemptions: ['discountValue'],
  membership_plans: ['price', 'discountPercentage'],
  payments: ['amount'],
}

const client = new MongoClient(uri)
await client.connect()
const db = client.db(dbName)

for (const [col, fields] of Object.entries(FLOAT_FIELDS)) {
  for (const field of fields) {
    const cursor = db.collection(col).find({ [field]: { $type: 'string' } })
    let n = 0
    while (await cursor.hasNext()) {
      const doc = await cursor.next()
      const raw = doc[field]
      if (raw == null || raw === '') {
        await db.collection(col).updateOne({ _id: doc._id }, { $unset: { [field]: '' } })
      } else {
        const num = Number(raw)
        if (!Number.isFinite(num)) continue
        await db.collection(col).updateOne({ _id: doc._id }, { $set: { [field]: num } })
      }
      n++
    }
    console.log(`${col}.${field}: coerced ${n}`)
  }
}

for (const { name } of await db.listCollections().toArray()) {
  const res = await db.collection(name).updateMany({ id: { $exists: true } }, { $unset: { id: '' } })
  if (res.modifiedCount) console.log(`${name}: unset id on ${res.modifiedCount}`)
}

await client.close()
console.log('coerce done')
