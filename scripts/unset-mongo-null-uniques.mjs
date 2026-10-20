import { createRequire } from 'node:module'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const { MongoClient } = require(join(root, 'node_modules', 'mongodb'))
const { config } = require(join(root, 'node_modules', 'dotenv'))
config({ path: join(root, '.env') })

const uri = process.env.MONGODB_URI
if (!uri) throw new Error('MONGODB_URI required')
const dbName = process.env.MONGODB_DB || 'loji'

/** Optional unique fields — null breaks Mongo unique indexes */
const TARGETS = [
  ['users', 'email'],
  ['coupon_claims', 'couponUnitId'],
  ['user_memberships', 'paymentId'],
  ['payments', 'razorpayOrderId'],
  ['payments', 'razorpayPaymentId'],
]

const client = new MongoClient(uri)
await client.connect()
const db = client.db(dbName)

for (const [col, field] of TARGETS) {
  const res = await db.collection(col).updateMany(
    { $or: [{ [field]: null }, { [field]: '' }] },
    { $unset: { [field]: '' } },
  )
  console.log(`${col}.${field}: unset ${res.modifiedCount}`)
}

await client.close()
console.log('done')
