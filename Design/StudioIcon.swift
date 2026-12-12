// Render the workshop icon master with: swift Design/StudioIcon.swift Design/StudioIcon.png
import AppKit

let launcher = CommandLine.arguments.contains("--launcher")
let ctx = CGContext(data: nil, width: 1024, height: 1024, bitsPerComponent: 8, bytesPerRow: 0,
                    space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
typealias Pt = CGPoint
func paint(_ hex:Int, _ alpha: CGFloat = 1) -> CGColor {
    CGColor(red: CGFloat(hex >> 16)/255, green: CGFloat(hex >> 8 & 255)/255,
            blue: CGFloat(hex & 255)/255, alpha: alpha)
}
func shade(_ path:CGPath, _ palette:[Int], _ a:Pt, _ b:Pt) {
    ctx.saveGState()
    ctx.addPath(path); ctx.clip()
    let g = CGGradient(colorsSpace: nil, colors: palette.map {paint($0)} as CFArray, locations: nil)!
    ctx.drawLinearGradient(g, start: a, end: b, options: [.drawsBeforeStartLocation,.drawsAfterEndLocation])
    ctx.restoreGState()
}
func outline(_ path:CGPath, _ hex:Int, _ width:CGFloat, _ opacity:CGFloat = 1) {
    ctx.addPath(path); ctx.setLineWidth(width); ctx.setStrokeColor(paint(hex,opacity)); ctx.strokePath()
}
func fill(_ path:CGPath, _ color:Int, _ opacity:CGFloat = 1) {
    ctx.addPath(path); ctx.setFillColor(paint(color,opacity)); ctx.fillPath()
}
func facet(_ points:[Pt]) -> CGPath {
    let p=CGMutablePath(); p.addLines(between: points); p.closeSubpath();return p
}
func ground(_ inset:CGFloat) -> CGPath {
    let radius=CGFloat(195)-inset
    return CGPath(roundedRect:CGRect(x:100+inset,y:100+inset,width:824-2*inset,height:824-2*inset),
                  cornerWidth:radius,cornerHeight:radius,transform:nil)
}
ctx.saveGState()
ctx.setShadow(offset: CGSize(width:0,height:-13), blur:22,color:paint(0x45162d,0.38))
fill(ground(0),0x6d102f);ctx.restoreGState()
shade(ground(1),[0xf4a5ae,0xad3857,0x620f2d],Pt(x:460,y:920),Pt(x:580,y:105))
shade(ground(9),launcher ? [0x503047,0x301c36,0x140f23] : [0xd86278,0xac244c,0x801033,0x530e2b],Pt(x:325,y:940),Pt(x:710,y:104))
outline(ground(10),0xffd2bf,2,0.7)
outline(ground(28),0xffcbab,2,0.52)
ctx.translateBy(x:512,y:512)
if launcher { ctx.translateBy(x:147,y:95); ctx.scaleBy(x:0.62,y:0.62) }
let ring=CGPath(ellipseIn:CGRect(x:-272,y:-272,width:544,height:544),transform:nil)
outline(ring,0xffc083,6,0.8)
outline(CGPath(ellipseIn:CGRect(x:-285,y:-285,width:570,height:570),transform:nil),0xffcda6,2,0.65)
func petal(_ scale:CGFloat, _ angle:CGFloat, _ back:Bool) {
    ctx.saveGState()
    ctx.rotate(by:angle);ctx.scaleBy(x:scale,y:scale)
    let p=CGMutablePath()
    p.move(to:Pt(x:0,y:12))
    p.addCurve(to:Pt(x:-21,y:356),control1:Pt(x:-188,y:149),control2:Pt(x:-50,y:246))
    p.addCurve(to:Pt(x:0,y:12),control1:Pt(x:13,y:286),control2:Pt(x:183,y:222))
    ctx.saveGState()
    ctx.setShadow(offset: CGSize(width:1,height:-8),blur:13,color:paint(0x45051c,0.54))
    fill(p,0xffc2ac);ctx.restoreGState()
    shade(p,back ? [0xc52e59,0xff95ae,0xfff0dd] : [0xd43e63,0xffccda,0xfff8ec,0xfffcf5],Pt(x:14,y:38),Pt(x:-16,y:353))
    let fold=CGMutablePath()
    fold.move(to:Pt(x:-21,y:356))
    fold.addCurve(to:Pt(x:0,y:12),control1:Pt(x:13,y:286),control2:Pt(x:183,y:222))
    fold.addCurve(to:Pt(x:-21,y:356),control1:Pt(x:-46,y:176),control2:Pt(x:50,y:213))
    shade(fold,back ? [0x9d1748,0xf25787,0xffb9ae]:[0xb21c51,0xf87ba3,0xffe4db],Pt(x:36,y:48),Pt(x:-32,y:315))
    outline(p,0xffe9cb,4,0.94)
    let rib=CGMutablePath()
    rib.move(to:Pt(x:-4,y:70))
    rib.addCurve(to:Pt(x:-6,y:262),control1:Pt(x:-51,y:183),control2:Pt(x:5,y:193))
    outline(rib,0xffefcf,4,0.95)
    ctx.restoreGState()
}
for i in 0..<6 {petal(0.70,CGFloat(i)*(.pi/3)+(.pi/6),true)}
for i in 0..<6 {petal(1,CGFloat(i)*(.pi/3),false)}
let jewel=facet([Pt(x:0,y:110),Pt(x:78,y:0),Pt(x:0,y:-110),Pt(x:-78,y:0)])
shade(jewel,[0xfff6df,0xe49458,0xffe9b2],Pt(x:-18,y:84),Pt(x:30,y:-83))
let north=Pt(x:0,y:83),east=Pt(x:57,y:0),south=Pt(x:0,y:-83),west=Pt(x:-57,y:0),heart=Pt(x:-10,y:19)
fill(facet([north,east,heart]),0xff5082)
fill(facet([north,west,heart]),0xffb8be)
fill(facet([south,east,heart]),0x8d0031)
fill(facet([south,west,heart]),0xda0745)
outline(jewel,0xfff3db,4)
func star(_ x:CGFloat,_ y:CGFloat,_ size:CGFloat) {
    ctx.saveGState();ctx.translateBy(x:x,y:y);ctx.scaleBy(x:size*0.7,y:size)
    let ray=CGMutablePath(); ray.move(to:Pt(x:0,y:1))
    for pt in [Pt(x:1,y:0),Pt(x:0,y:-1),Pt(x:-1,y:0),Pt(x:0,y:1)] {
        ray.addQuadCurve(to:pt,control:.zero)
    }
    fill(ray,0xffefca);ctx.restoreGState()
}
star(237,235,59);star(-238,-232,44);star(-10,19,33)
if launcher {
    ctx.setLineCap(.round);ctx.setLineJoin(.round)
    let caret=CGMutablePath()
    caret.addLines(between:[Pt(x:-735,y:-149),Pt(x:-539,y:-321),Pt(x:-735,y:-493)])
    caret.move(to:Pt(x:-444,y:-493));caret.addLine(to:Pt(x:-191,y:-493))
    outline(caret,0xffecd6,68)
}
try NSBitmapImageRep(cgImage:ctx.makeImage()!).representation(using:.png,properties:[:])!.write(to:URL(fileURLWithPath:CommandLine.arguments[1]))
