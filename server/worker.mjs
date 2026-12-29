import { parentPort, workerData } from 'node:worker_threads'
import { compute } from './frames.mjs'

parentPort.postMessage(compute(workerData))
