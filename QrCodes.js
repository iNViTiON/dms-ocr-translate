.pragma library

// QR codes as zbarimg reads them (the scan script in OCRWidget.qml).
//
// zbarimg runs in binary mode (-Sqrcode.binary), which passes each code's bytes through
// unchanged: zbar's own charset guess reads UTF-8 without an ECI marker (Thai, for one) as
// Shift-JIS. --raw prints the codes one after another, each followed by a newline, so codes
// that hold newlines can't be told apart from that alone. For two or more lines the script
// adds zbarimg's --xml output: its base64 data is broken for bytes over 0x7f (sign extension),
// but the length attribute is right, and the data zbar writes as plain CDATA is printable ASCII,
// so its length is the byte count too. The lengths cut the raw output into codes.

// Bytes of one code point in UTF-8.
function utf8Bytes(codePoint) {
    return codePoint < 0x80 ? 1 : codePoint < 0x800 ? 2 : codePoint < 0x10000 ? 3 : 4;
}

// Index in text after `bytes` UTF-8 bytes from `start`, or -1 if they don't end on a character.
function advance(text, start, bytes) {
    let i = start;
    let n = 0;
    while (n < bytes && i < text.length) {
        const cp = text.codePointAt(i);
        n += utf8Bytes(cp);
        i += cp > 0xffff ? 2 : 1;
    }
    return n === bytes ? i : -1;
}

// Byte length of each code in the --xml output, in order; null if a symbol can't be read.
function lengths(xml) {
    const result = [];
    const symbols = xml.match(/<symbol\b[\s\S]*?<\/symbol>/g) || [];
    for (let s = 0; s < symbols.length; s++) {
        const data = /<data([^>]*)>([\s\S]*?)<\/data>/.exec(symbols[s]);
        if (!data) return null;
        const length = /\blength='(\d+)'/.exec(data[1]);
        if (length) {
            result.push(parseInt(length[1], 10));
        } else {
            // "]]>" inside the data is written as two CDATA sections.
            result.push(data[2].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").length);
        }
    }
    return result;
}

// The codes' texts. raw: zbarimg's --raw output; xml: its --xml output, or "" when the raw
// output has one line (one code) or holds zbar's converted text instead of the raw bytes.
// When the two don't fit together, everything comes back as one block rather than wrongly cut.
function parse(xml, raw) {
    const text = raw.endsWith("\n") ? raw : raw + "\n";
    const whole = [text.slice(0, -1)];
    if (xml.trim() === "") return whole;
    const sizes = lengths(xml);
    if (!sizes || sizes.length === 0) return whole;
    const codes = [];
    let at = 0;
    for (let c = 0; c < sizes.length; c++) {
        const end = advance(text, at, sizes[c]);
        if (end < 0 || text.charAt(end) !== "\n") return whole;
        codes.push(text.substring(at, end));
        at = end + 1;
    }
    return at === text.length ? codes : whole;
}

// A web link that can be opened in the browser. Other schemes (file:, intent:, ...) are only shown.
function isLink(text) {
    return /^https?:\/\/[^\s]+$/i.test(text.trim());
}
