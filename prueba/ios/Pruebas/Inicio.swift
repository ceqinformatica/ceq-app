import XCTest
final class Inicio: XCTestCase {
  let safari = XCUIApplication(bundleIdentifier: "com.apple.mobilesafari")
  let inicio = XCUIApplication(bundleIdentifier: "com.apple.springboard")
  var n = 0
  func foto(_ nombre: String) {
    n += 1
    let d = XCUIScreen.main.screenshot().pngRepresentation
    try? d.write(to: URL(fileURLWithPath: "/tmp/fotos-inicio/\(String(format: "%02d", n))-\(nombre).png"))
  }
  func primero(_ app: XCUIApplication, _ textos: [String], _ espera: TimeInterval = 8) -> XCUIElement? {
    let fin = Date().addingTimeInterval(espera)
    let p = NSPredicate(format: "label IN %@ OR identifier IN %@", textos, textos)
    while Date() < fin {
      let e = app.descendants(matching: .any).matching(p).allElementsBoundByIndex.first { $0.exists && $0.isEnabled && $0.isHittable }
      if let e { return e }
      usleep(400_000)
    }
    return nil
  }
  var registro = ""
  func anotar(_ x: String) { registro += x + "\n"; try? registro.write(toFile: "/tmp/fotos-inicio/notas.txt", atomically: true, encoding: .utf8) }
  /// Un toque de verdad, en el lugar donde se ve el botón.
  func saltar(_ app: XCUIApplication) {
    let b = app.webViews.buttons["Saltar el recorrido"].firstMatch
    anotar("Saltar: existe \(b.exists) tocable \(b.exists && b.isHittable) marco \(b.exists ? "\(b.frame)" : "-")")
    if b.exists { b.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5)).tap(); sleep(3); anotar("después: existe \(b.exists)") }
    if b.exists { b.tap(); sleep(3); anotar("segundo toque: existe \(b.exists)") }
  }
  /// Solo el teclado, en Safari: abrirlo, escribir, cerrarlo, y otra vez.
  func testTeclado() throws {
    continueAfterFailure = true
    XCUIDevice.shared.system.open(URL(string: "http://localhost:8081/")!)
    _ = safari.wait(for: .runningForeground, timeout: 30)
    _ = safari.webViews.buttons["Saltar el recorrido"].waitForExistence(timeout: 90)
    sleep(2); primero(safari, ["Close"], 2)?.tap(); sleep(1); saltar(safari)
    primero(safari, ["Preguntale a Curie"], 6)?.tap(); sleep(3); foto("curie")
    let campo = safari.webViews.textViews.firstMatch
    guard campo.waitForExistence(timeout: 10) else { XCTFail("no está el campo"); return }
    for v in 1...2 {
      campo.tap(); usleep(600_000); foto("v\(v)-abriendo"); sleep(3); foto("v\(v)-teclado")
      campo.typeText("Hola"); sleep(1); foto("v\(v)-escribiendo")
      primero(safari, ["Done", "Listo"], 6)?.tap(); sleep(1); foto("v\(v)-cerrando"); sleep(3); foto("v\(v)-cerrado")
    }
  }
  func testAgregar() throws {
    continueAfterFailure = true
    XCUIDevice.shared.system.open(URL(string: "http://localhost:8081/")!)
    _ = safari.wait(for: .runningForeground, timeout: 30)
    if !safari.webViews.buttons["Saltar el recorrido"].waitForExistence(timeout: 90) { XCUIDevice.shared.system.open(URL(string: "http://localhost:8081/")!); _ = safari.webViews.buttons["Saltar el recorrido"].waitForExistence(timeout: 60) }
    sleep(2); foto("safari-recorrido"); primero(safari, ["Close"], 2)?.tap(); sleep(1); saltar(safari); foto("safari")
    primero(safari, ["Preguntale a Curie"], 4)?.tap(); sleep(3); foto("safari-curie")
    if safari.webViews.textViews.firstMatch.waitForExistence(timeout: 4) { safari.webViews.textViews.firstMatch.tap(); sleep(3); foto("safari-teclado"); safari.webViews.textViews.firstMatch.typeText("Hola"); sleep(1); foto("safari-escribiendo"); primero(safari, ["Done", "Listo"], 5)?.tap(); sleep(3); foto("safari-sin-teclado") }
    primero(safari, ["Volver", "Atrás"], 4)?.tap(); sleep(2); foto("safari-volver")
    if let c = primero(safari, ["Continue", "Close", "Not Now"], 2) { c.tap() }
    if primero(safari, ["Share", "ShareButton"], 3) == nil { primero(safari, ["More", "MoreMenuButton", "PageFormatMenuButton", "Page Menu"], 5)?.tap(); sleep(2); foto("menu") }
    primero(safari, ["Share", "ShareButton"], 5)?.tap(); sleep(3); foto("compartir")
    if primero(safari, ["Add to Home Screen"], 3) == nil { primero(safari, ["View More", "More", "Show More"], 3)?.tap(); sleep(2); safari.swipeUp(); sleep(1); foto("mas") }
    primero(safari, ["Add to Home Screen"], 20)?.tap(); sleep(8); foto("agregar")
    let agregar = primero(safari, ["Add"], 40)
    if agregar == nil { try safari.debugDescription.write(toFile: "/tmp/fotos-inicio/arbol-agregar.txt", atomically: true, encoding: .utf8) }
    agregar?.tap(); sleep(6)
    XCUIDevice.shared.press(.home); sleep(2); foto("pantalla-de-inicio")
    let icono = inicio.icons.matching(NSPredicate(format: "label BEGINSWITH 'Portal FCQ'")).firstMatch
    anotar("ícono: existe \(icono.exists) cuántos \(inicio.icons.matching(NSPredicate(format: "label BEGINSWITH 'Portal FCQ'")).count)")
    for _ in 0..<3 where !(icono.exists && icono.isHittable) { inicio.swipeLeft(); sleep(2); foto("pantalla-de-inicio-2") }
    guard icono.exists, icono.isHittable else { try inicio.debugDescription.write(toFile: "/tmp/fotos-inicio/arbol.txt", atomically: true, encoding: .utf8); XCTFail("no quedó el ícono"); return }
    anotar("marco del ícono \(icono.frame)")
    icono.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.4)).tap(); usleep(700_000); foto("abriendo"); sleep(12); foto("abierta")
    let web = XCUIApplication(bundleIdentifier: "com.apple.webapp")
    let app = web.exists ? web : inicio
    _ = app.webViews.buttons["Saltar el recorrido"].waitForExistence(timeout: 40); saltar(app); foto("app-inicio")
    for t in ["Mi carrera", "Firma", "Agenda", "Más"] { primero(app, [t], 4)?.tap(); sleep(2); foto("app-" + t.replacingOccurrences(of: " ", with: "-")) }
    // Cambiar de pestaña con el dedo: un golpe corto, y desplazar para abajo no cambia.
    primero(app, ["Inicio"], 4)?.tap(); sleep(2)
    let medio = app.coordinate(withNormalizedOffset: CGVector(dx: 0.7, dy: 0.3))
    medio.press(forDuration: 0.01, thenDragTo: app.coordinate(withNormalizedOffset: CGVector(dx: 0.4, dy: 0.31)), withVelocity: .fast, thenHoldForDuration: 0); sleep(2); foto("dedo-a-carrera")
    app.swipeUp(); sleep(2); foto("dedo-abajo")
    let materia = app.webViews.buttons.matching(NSPredicate(format: "label CONTAINS 'Aprobada' OR label CONTAINS 'aprobada' OR label CONTAINS 'Cursando'")).allElementsBoundByIndex.first { $0.isHittable && $0.frame.midY > 220 && $0.frame.midY < 640 }
    anotar("materia: \(materia?.label ?? "no está")")
    materia?.tap(); usleep(120_000); foto("materia-entrando"); sleep(3); foto("materia")
    primero(app, ["Final"], 4)?.tap(); sleep(2); foto("materia-final")
    primero(app, ["Volver", "Atrás"], 4)?.tap(); sleep(2); foto("materia-volver")
    anotar("volvió: \(app.webViews.staticTexts["Segundo nivel"].exists)")
    primero(app, ["Más"], 4)?.tap(); sleep(2)
    primero(app, ["Tutorías"], 4)?.tap(); usleep(120_000); foto("tutorias-entrando"); sleep(3); foto("tutorias")
    primero(app, ["Volver", "Atrás"], 4)?.tap(); sleep(2); foto("tutorias-volver")
    primero(app, ["Más"], 4)?.tap(); sleep(2)
    primero(app, ["Preguntale a Curie"], 4)?.tap(); sleep(3); foto("app-curie")
    let campo = app.textViews.firstMatch
    if campo.waitForExistence(timeout: 4) { campo.tap(); sleep(2); foto("app-teclado"); campo.typeText("Hola"); sleep(1); foto("app-escribiendo"); primero(app, ["Done", "Listo"], 6)?.tap(); sleep(3); foto("app-cerrado") }
    try app.debugDescription.write(toFile: "/tmp/fotos-inicio/arbol.txt", atomically: true, encoding: .utf8)
  }
}
