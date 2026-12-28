// Run by osascript on a Mac: a small see-through window over every program, in
// which the penguin pops up, waves, and leaves after five seconds or a click.
//   osascript -l JavaScript penguin.js <folder of the pictures> [always]
// Without "always" it does nothing while Claude itself is in front.
// In this language a method that takes nothing runs when it is named, with no ().
ObjC.import('AppKit')

var WIDTH = 236
var HEIGHT = 156
var BODY_W = 116
var BODY_H = 130
var STAY = 5
var LEAVE = 0.28

function isClaudeInFront() {
  var app = $.NSWorkspace.sharedWorkspace.frontmostApplication
  if (app.isNil()) return false
  return /^com\.anthropic\./.test(String(ObjC.unwrap(app.bundleIdentifier)))
}

function picture(path) {
  var image = $.NSImage.alloc.initWithContentsOfFile($(path))
  if (image.isNil()) throw new Error('no picture at ' + path)
  return image
}

function pictureView(image, rect) {
  var view = $.NSImageView.alloc.initWithFrame(rect)
  view.setImageScaling(1) // each axis by itself, for the stretch
  view.setImage(image)
  return view
}

function run(argv) {
  var folder = argv[0]
  var isAlways = argv[1] === 'always'
  if (!isAlways && isClaudeInFront()) return 'claude-in-front'

  var app = $.NSApplication.sharedApplication
  app.setActivationPolicy(1) // accessory: no Dock icon, takes no focus

  var wings = []
  for (var i = 0; i < 8; i++) wings.push(picture(folder + '/wing-' + i + '.png'))

  var room = $.NSScreen.mainScreen.visibleFrame
  var x = room.origin.x + room.size.width - WIDTH - 12
  var y = room.origin.y
  // Borderless, and never made the active window; buffered.
  var panel = $.NSPanel.alloc.initWithContentRectStyleMaskBackingDefer(
    $.NSMakeRect(x, y, WIDTH, HEIGHT),
    128,
    2,
    false,
  )
  panel.setOpaque(false)
  panel.setBackgroundColor($.NSColor.clearColor)
  panel.setHasShadow(false)
  panel.setHidesOnDeactivate(false)
  panel.setLevel(25)
  // On every desktop, and over a full-screen program.
  panel.setCollectionBehavior(1 | 16 | 256)

  var left = WIDTH - BODY_W
  var body = pictureView(wings[0], $.NSMakeRect(left, -BODY_H, BODY_W, BODY_H))
  var bubble = pictureView(picture(folder + '/bubble.png'), $.NSMakeRect(6, 72, 116, 46))
  bubble.setHidden(true)
  panel.contentView.addSubview(body)
  panel.contentView.addSubview(bubble)
  panel.orderFrontRegardless

  var started = Date.now()
  var leftAt = null
  var checkedAt = 0
  var wasPressed = $.NSEvent.pressedMouseButtons > 0
  while (true) {
    var t = (Date.now() - started) / 1000

    var isPressed = $.NSEvent.pressedMouseButtons > 0
    if (isPressed && !wasPressed && leftAt === null) {
      var at = $.NSEvent.mouseLocation
      if (at.x >= x && at.x <= x + WIDTH && at.y >= y && at.y <= y + HEIGHT) leftAt = t
    }
    wasPressed = isPressed
    if (!isAlways && leftAt === null && t - checkedAt > 0.4) {
      checkedAt = t
      if (isClaudeInFront()) leftAt = t
    }
    if (t >= STAY && leftAt === null) leftAt = t
    var gone = leftAt === null ? 0 : (t - leftAt) / LEAVE
    if (gone >= 1) break

    var spring = t > 1.1 ? 0 : -BODY_H * Math.exp(-6.5 * t) * Math.cos(11 * t)
    var tall = t > 1.1 ? 1 : 1 + 0.14 * Math.exp(-4.5 * t) * Math.cos(11 * t + 0.6)
    var wide = 2 - tall
    var isWaving = (t > 0.2 && t < 2.7) || (t > 3.4 && t < 4.7)
    var wing = isWaving ? Math.round(3.5 - 3.5 * Math.cos(t * 10.5)) : 3
    body.setImage(wings[wing])
    body.setFrame(
      $.NSMakeRect(
        left + (BODY_W * (1 - wide)) / 2,
        spring - BODY_H * gone * gone,
        BODY_W * wide,
        BODY_H * tall,
      ),
    )
    bubble.setHidden(leftAt !== null || t < 0.33)

    // Lets the window draw, and takes the clicks meant for it.
    var event = app.nextEventMatchingMaskUntilDateInModeDequeue(
      0xffffffff,
      $.NSDate.dateWithTimeIntervalSinceNow(0.016),
      $.NSDefaultRunLoopMode,
      true,
    )
    if (!event.isNil()) app.sendEvent(event)
  }
  panel.orderOut(null)
  return 'shown'
}
