import Cocoa

// Draws the app icon: a green rounded square with a white up arrow.
let size = 1024
let rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: size, pixelsHigh: size, bitsPerSample: 8,
                           samplesPerPixel: 4, hasAlpha: true, isPlanar: false,
                           colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep)
let box = NSRect(x: 100, y: 100, width: 824, height: 824)
let shape = NSBezierPath(roundedRect: box, xRadius: 186, yRadius: 186)
NSGradient(starting: NSColor(red: 0.10, green: 0.56, blue: 0.38, alpha: 1),
           ending: NSColor(red: 0.04, green: 0.40, blue: 0.27, alpha: 1))!.draw(in: shape, angle: -90)
let arrow = NSBezierPath()
arrow.lineWidth = 72
arrow.lineCapStyle = .round
arrow.lineJoinStyle = .round
arrow.move(to: NSPoint(x: 512, y: 330))
arrow.line(to: NSPoint(x: 512, y: 694))
arrow.move(to: NSPoint(x: 352, y: 534))
arrow.line(to: NSPoint(x: 512, y: 694))
arrow.line(to: NSPoint(x: 672, y: 534))
NSColor.white.setStroke()
arrow.stroke()
NSGraphicsContext.current = nil
try! rep.representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: CommandLine.arguments[1]))
