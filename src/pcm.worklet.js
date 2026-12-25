// Average the microphone's native samples into 16 kHz mono PCM. Keep the
// fractional position across render quanta, including on 44.1 kHz devices.
class DictationPCM extends AudioWorkletProcessor {
  frame = new Int16Array(1024)
  size = 0
  phase = 0
  sum = 0
  count = 0
  done = false

  constructor() {
    super()
    this.port.onmessage = () => {
      this.done = true
      if (this.size) this.port.postMessage(this.frame.slice(0,this.size))
      this.port.postMessage(null)
    }
  }

  process(inputs) {
    if (this.done) return false
    const samples = inputs[0]?.[0]
    if (!samples) return true
    for (const sample of samples) {
      this.sum += sample
      ++this.count
      this.phase += 16000
      if (this.phase < sampleRate) continue
      this.phase -= sampleRate
      const value = Math.min(1,Math.max(-1,this.sum/this.count))
      this.sum = this.count = 0
      this.frame[this.size++] = value < 0 ? value*32768 : value*32767
      if (this.size === this.frame.length) {
        this.port.postMessage(this.frame,[this.frame.buffer])
        this.frame = new Int16Array(1024)
        this.size = 0
      }
    }
    return true
  }
}
registerProcessor('dictation-pcm',DictationPCM)
