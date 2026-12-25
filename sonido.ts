// Los sonidos del juego: cortos, fabricados por el programa, sin archivos de audio y sin reproducción que bloquee (todo
// suena en segundo plano). Cada sonido es un búfer hecho de pasos. Un paso tiene 12 bytes: forma de onda, tono,
// duración y volumen.
let sonidoActivo = true
let ultimoCapituloCine = -1
let sonidoExtraer = music.createSoundEffect(WaveShape.Noise, 600, 130, 70, 0, 75,
    SoundExpressionEffect.None, InterpolationCurve.Curve)
let sonidoPoner = music.createSoundEffect(WaveShape.Triangle, 330, 180, 80, 0, 100,
    SoundExpressionEffect.None, InterpolationCurve.Curve)
// Extraer y poner bloques suena muchas veces. Por eso el juego solo vuelve a calcular sus pasos cuando
// cambia el volumen.
let pasosExtraer: Buffer = null
let pasosPoner: Buffer = null
let volumenPasos = -1
// Melodías: cada número es un tono en hercios, 0 es un silencio.
let sonidoExito = [523, 0, 784, 1047]
let sonidoCristal = [659, 784, 988, 1319]
let melodiaCine = [262, 392, 523, 0, 784, 659, 587, 523]
// Los sonidos que aún están sonando y cuándo termina cada uno.
let sonidosActivos: Buffer[] = []
let finSonidoMs: number[] = []
let ultimaLimpieza = 0

// Para la salida de sonido. En el Calliope mini es solo un freno de emergencia (ver enviarSonido): justo después de
// parar, la salida de sonido recibe un bloque vacío y puede quedarse quieta hasta el próximo reinicio. Entonces cada
// sonido nuevo se quedaría en la memoria hasta llenarla, y el juego se bloquearía.
//% shim=music::stopPlaying
function pararSalidaSonido() { }

// El informe de memoria del Calliope mini: cuántas veces se ha limpiado (byte 0), qué tamaño tiene la memoria (byte 8)
// y cuántos bytes quedan libres (byte 12). En el simulador no hay informe (null).
//% shim=pxt::getGCStats
function informeMemoria(): Buffer { return null }

// Entrega un sonido a la salida de sonido. Ella lee el búfer mientras suena, y silenciar escribe en él. Por eso nunca
// hay que entregar un búfer que se necesite otra vez.
function enviarSonido(sonido: Buffer) {
    let ahora = control.millis()
    for (let i = sonidosActivos.length - 1; i >= 0; i--) {
        if (finSonidoMs[i] <= ahora) {
            sonidosActivos.removeAt(i)
            finSonidoMs.removeAt(i)
        }
    }
    // Freno de emergencia: si queda libre menos de un octavo de la memoria, la salida de sonido se para, como mucho una
    // vez por limpieza.
    let informe = informeMemoria()
    if (informe && informe.getNumber(NumberFormat.UInt32LE, 12) * 8 < informe.getNumber(NumberFormat.UInt32LE, 8)) {
        let limpieza = informe.getNumber(NumberFormat.UInt32LE, 0)
        if (limpieza != ultimaLimpieza) {
            ultimaLimpieza = limpieza
            pararSalidaSonido()
        }
    }
    let duracionMs = 50
    for (let i = 0; i < sonido.length; i += 12) duracionMs += sonido.getNumber(NumberFormat.UInt16LE, i + 4)
    sonidosActivos.push(sonido)
    finSonidoMs.push(ahora + duracionMs)
    music.playInstructions(0, sonido)
}
// Deja mudos todos los sonidos que suenan sin parar la salida de sonido: la onda 0 es silencio, y con un milisegundo
// por paso el resto termina enseguida. El simulador toca una copia; allí sí se para la salida.
function silenciar() {
    if (!informeMemoria()) pararSalidaSonido()
    while (sonidosActivos.length > 0) {
        let sonido = sonidosActivos.pop()
        finSonidoMs.pop()
        for (let i = 0; i < sonido.length; i += 12) {
            sonido.setNumber(NumberFormat.UInt8LE, i, 0)
            sonido.setNumber(NumberFormat.UInt16LE, i + 4, 1)
        }
    }
}
// Toca notas de la misma duración como un solo sonido (onda triangular).
function tocarNotas(notas: number[], duracionNotaMs: number) {
    let suave = (music.volume() * music.volume()) >> 8
    let sonido = control.createBuffer(notas.length * 12)
    for (let i = 0; i < notas.length; i++) {
        let fuerte = notas[i] == 0 ? 0 : (255 * suave) >> 6
        sonido.setNumber(NumberFormat.UInt8LE, i * 12, 1)
        sonido.setNumber(NumberFormat.UInt16LE, i * 12 + 2, notas[i])
        sonido.setNumber(NumberFormat.UInt16LE, i * 12 + 4, duracionNotaMs)
        sonido.setNumber(NumberFormat.UInt16LE, i * 12 + 6, fuerte)
        sonido.setNumber(NumberFormat.UInt16LE, i * 12 + 8, fuerte)
        sonido.setNumber(NumberFormat.UInt16LE, i * 12 + 10, notas[i])
    }
    enviarSonido(sonido)
}
// Un sonido que se desliza de un tono y un volumen a otro.
function tocarDeslizamiento(formaOnda: WaveShape, desdeTono: number, hastaTono: number,
    desdeVolumen: number, hastaVolumen: number, duracionMs: number) {
    enviarSonido(music.createSoundEffect(formaOnda, desdeTono, hastaTono, desdeVolumen, hastaVolumen, duracionMs,
        SoundExpressionEffect.None, InterpolationCurve.Curve).toBuffer())
}
function tocarSonido(claseSonido: number) {
    if (!sonidoActivo) return
    if (claseSonido == 2) tocarNotas(sonidoExito, 212)
    else if (claseSonido == 3) tocarNotas(sonidoCristal, 184)
    else {
        if (volumenPasos != music.volume()) {
            volumenPasos = music.volume()
            pasosExtraer = sonidoExtraer.toBuffer()
            pasosPoner = sonidoPoner.toBuffer()
        }
        enviarSonido((claseSonido == 0 ? pasosExtraer : pasosPoner).slice(0))
    }
}
function tocarSonidoCine(capitulo: number) {
    // Cada capítulo de la película (cineCapituloEnMomento) tiene su propio sonido al comenzar.
    if (capitulo == ultimoCapituloCine) return
    ultimoCapituloCine = capitulo
    if (!sonidoActivo) return
    if (capitulo == 0) {
        tocarDeslizamiento(WaveShape.Sine, 65, 98, 45, 15, 4400)
        tocarNotas([131, 196, 294, 392, 330, 392, 294, 196], 552)
    }
    if (capitulo == 1) tocarDeslizamiento(WaveShape.Triangle, 130, 1046, 12, 85, 2200)
    if (capitulo == 2) {
        tocarDeslizamiento(WaveShape.Noise, 150, 2100, 12, 90, 2400)
        tocarNotas([262, 294, 330, 392, 523, 0, 659, 784], 332)
    }
    // La tarjeta “Calliope Hacker presenta” recibe una melodía de reconocimiento; el título (capítulo 4) toca las
    // mismas notas más despacio.
    if (capitulo == 3) {
        tocarNotas(melodiaCine, 428)
        tocarDeslizamiento(WaveShape.Triangle, 260, 65, 110, 0, 1200)
    }
    if (capitulo == 4) {
        tocarDeslizamiento(WaveShape.Sawtooth, 120, 35, 115, 0, 1400)
        tocarNotas(melodiaCine, 600)
    }
    if (capitulo == 5) tocarNotas([659, 784, 1047], 272)
}
