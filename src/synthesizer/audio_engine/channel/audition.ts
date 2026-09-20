import type { MIDIChannel } from "./midi_channel";

/**
 * Note IDs an OUTSIDE caller owns, kept in a range the channel's own counter
 * can never reach: `noteOnID` only ever counts up from zero, so a negative id
 * belongs to an audition and nothing else. That separation is the whole point —
 * `noteOff` releases the OLDEST note-on of a key (the MIDI convention for
 * overlapping notes), which is right for a performance and wrong for an editor,
 * where releasing an auditioned note would end whichever sequenced note of the
 * same key happened to start first.
 *
 * The caller allocates them, as the host does for VST3's `noteId` and CLAP's
 * `note_id` — this side only promises never to mint a negative one itself.
 */

/**
 * Starts an auditioned note carrying `noteID`, outside the channel's own
 * note-on numbering — so no note-off of the ordinary kind can ever match it,
 * and it can never take one of theirs.
 */
export function auditionOn(
    this: MIDIChannel,
    midiNote: number,
    velocity: number,
    noteID: number
) {
    this.noteOn(midiNote, velocity, true, noteID);
}

/**
 * Releases the voices of exactly one auditioned note.
 *
 * Neither counter moves: they pair the channel's own note-ons with its own
 * note-offs, and an audition took no place in that queue. The sustain pedal is
 * not consulted either — an audition ends when the gesture that asked for it
 * ends, which is what the editor means by it.
 */
export function auditionOff(
    this: MIDIChannel,
    midiNote: number,
    noteID: number
) {
    if (midiNote > 127 || midiNote < 0) return;
    let othersOnKey = false;
    for (const v of this.synthCore.voices) {
        if (
            v.channel !== this.channel ||
            !v.isActive ||
            v.midiNote !== midiNote
        )
            continue;
        if (v.noteID === noteID) {
            if (!v.isInRelease) v.releaseVoice(this.synthCore.currentTime);
        } else if (!v.isInRelease) {
            othersOnKey = true;
        }
    }
    // `playingNotes` is a single flag per key, shared by everything that sounds
    // It: clearing it while a sequenced note of the same key is still held would
    // Tell mono mode the key is free.
    if (!othersOnKey) this.playingNotes[midiNote] = false;
}
