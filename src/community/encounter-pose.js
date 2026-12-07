// Ported from LonelySky native-broker-transport.js at d29858f322f735e122ef45c9c524f0ce104f5200.
// Keep LonelySail's existing v1 envelope and label so loaded staging clients can still pair.
export const EncounterPose = {
  label:'lonelysail-pose-v1',
  options:{ordered:false,maxRetransmits:0},

  accepts(channel) {
    return channel.label===this.label && channel.ordered===false && channel.maxRetransmits===0 &&
      channel.maxPacketLifeTime===null && channel.negotiated===false;
  },

  // Count before parsing without allocating a second encoded copy of each frame.
  utf8Bytes(text) {
    let size = 0;
    for (let i = 0; i < text.length; i++) {
      const code = text.charCodeAt(i);
      if (code < 0x80) size++;
      else if (code < 0x800) size += 2;
      else if (code >= 0xd800 && code <= 0xdbff && i + 1 < text.length && text.charCodeAt(i + 1) >= 0xdc00 && text.charCodeAt(i + 1) <= 0xdfff) { size += 4; i++; }
      else size += 3;
    }
    return size;
  },

  send(channel, frame, pose) {
    if (channel?.readyState!=='open' || channel.bufferedAmount>0) return false;
    // Skip queued samples. The next tick supplies the latest pose.
    Object.assign(frame,pose);
    frame.seq++;
    try { channel.send(JSON.stringify(frame)); return true; }
    catch { return false; }
  },

  read(raw, previousSequence) {
    if (typeof raw!=='string' || raw.length>380 || this.utf8Bytes(raw)>380) return null;
    let value;
    try { value=JSON.parse(raw); } catch { return null; }
    if (!value || typeof value!=='object' || Array.isArray(value) || value.v!==1 ||
        !Number.isSafeInteger(value.seq) || value.seq<=previousSequence) return null;
    return value;
  }
};
