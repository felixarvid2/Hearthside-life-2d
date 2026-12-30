export default `
#chores Hemmafix|Keeping house
@hands i.washHands - Tvätta händerna|Wash hands
-+stream boa.fbw-.rks!.rCi.nKn.riw Vrid på kranen|Turn the tap
soap+drop Gbr.rcn.Iik!.cIb.nXo.bcz Pumpa tvål|Pump soap
-+lather BOd.xcn+.BIi-.cIn+.Xin.bAa Gnid handflatorna|Rub palms
-+lather cnq.Mxd-.nid.xic!.nMd.cna Tvätta handryggen|Wash the backs
-+froth CCs.xMi_.IIo-.xxd!.cio_.BBq Fläta fingrarna|Interlace fingers
-+lather rki.XJm.jeh.iXq-.nxa.Ona Skrubba tummarna|Scrub thumbs
-+stream bww.onw~.iXr-.rIn+.BOd.ian Skölj bort skummet|Rinse the foam
-+drop nno.ggs!.ssh.AEl!.nSn.wws! Skaka av vattnet|Shake off drops
cloth cxo.kra.IId-.Qcn+.bxs.kae Torka mellan fingrarna|Dry between fingers
cloth IKb.cim+.bxc-.Jcu.Psw~.nwo Häng upp handduken|Hang up the towel

@dishes i.washDishes - Diska|Wash dishes
plate:plate bkn.gdv_.xbs!.Bkn+.Jbo.Oin Samla in disken|Collect the plates
spatula:dirty+crumbs Obe.Qkn-.zks!.ckn.gAs-.Qbo Skrapa av resterna|Scrape leftovers
soap:sponge+drop Pso.ckd-.Ika-.IBd!.Qko.Qab Löddra upp svampen|Soap the sponge
sponge:dirty+lather kdo.cia!.Xkd+.Cks-.Bii+.xkz Diska i cirklar|Scrub in circles
sponge:pan+lather xas.Rkn!.Iiv-.okn.Iav-.rbw Lossa det fastbrända|Scour a skillet
glass:brush+stream nni.Qcl+.xcm-.Bbd+.obk.Icz Gör rent glasets botten|Scrub a glass
plate+stream nco.Bxd+.Okd-.OMf~.Qcb.nAe Skölj båda sidor|Rinse both sides
cloth:plate czb.xin.Ibc+.XCt-.Bsa.ibo Torka kanten torr|Dry the rim
glass+gleam kco.Jbu.tco_.Shh~.jkt-.Okz Håll upp mot ljuset|Check against light
plate:glass krk.nXt.eir~.OBt.oet.eAx Ställ i diskstället|Fill the rack

@scrub i.cleanObject - Skura och putsa|Scrub and polish
spray+mist kbb.Sko.rkw-.pbo.Rkw-.gGv Spreja i sicksack|Zigzag spray
sponge+drop dna.ciq-.cia+.Xco-.ibq.evr Krama ur svampen|Squeeze a sponge
sponge+lather egv.gkv.Rxs.nif!.woe.eda Skrubba från sidan|Scrub across
brush+lather Bdi.RBd.gDv-.IBs!.eas.gxv Ta de trånga hörnen|Reach tight corners
cloth+mist xas.fbw!.Omi.gDr!.Rpr.eld Torka diagonalt|Wipe diagonally
brush ikc.kkg.Ubh.tpw_.sag.oba Borsta ovankanten|Brush the top edge
sponge+lather ars.xBl.gcs.iba!.Rcd.xGs! Gnugga en envis fläck|Work on one stain
cloth+drop kaa.CBb.Pnw+.sob-.ncf!.rib Vrid ur trasan|Wring out a rag
cloth+gleam iem.Nkg.bil_.ooe.wtw~.fch Polera med långa drag|Polish in long sweeps
-+gleam jsd.rbd~.OKr.das_.jlo.tkt Inspektera ytan|Inspect the finish

@mop i.mopFloor - Moppa golvet|Mop the floor
mop:bucket gdx.BIo-.jBa.eic.fPw_.clk Lyft moppen ur hinken|Lift the mop
mop+drop nMd.Xbd-.nxi+.cKa-.oNr-.bIc Vrid ur moppen|Twist the mop
mop+drop Jcd.rXw~.eLr!.Qks_.Iic.fMw Dra en bred båge|Mop a wide arc
mop xkm.cxi.iNs.gLv!.Xki.abp Dra mot fötterna|Pull towards the feet
mop+drop ocw.fFw~.cnm+.nNd-.Bkd.gLx Skjut in under kanten|Reach under the edge
mop+mist Qik.cNp.ilo-.zks!.ckp.Ika Vänd skaftet|Switch the grip
cloth+drop eao.gbs.lav_.zDv!.iGs.xAs! Torka upp sista droppen|Blot the last drop
mop:bucket+stream qni.iBa.gAx!.cBo.kik.oqe Skölj mopphuvudet|Rinse the mop head
mop+gleam bMa.rnr.gXv!.IBa.nKf.rNe Torrmoppa i åttor|Trace a figure eight
mop:bucket+gleam eai.sbo.PBt~.fbe.qkn.OBb Ställ undan hinken|Put away the bucket

@tidy i.tidyUp,c.square.dust0,c.square.dust1,c.square.dust2,c.square.dust3,c.square.dust4 - Plocka undan|Tidying up
duster+dust Bcn.Toe!.Ctu.Fpt~.tia.Qcr Vippa av en hylla|Dust a shelf
duster+dust iBm.iAl.sjn!.eci!.spb.wba Rengör runt bordsben|Dust around table legs
broom+crumbs qlu.ixr.gKr~.ika.iLr~.gkx Sopa ihop smulor|Gather crumbs
broom+crumbs nCt.Fir!.mQb.xbm~.jrt.wMw Sopa längs listen|Sweep the skirting
brush:dustpan+crumbs ggs.EAr-.LXx!.gAv.BKi+.gid Borsta upp på skyffeln|Fill the dustpan
dustpan:bag+crumbs BBr.Qki.Oia-.cQs-_.nki.iAk Töm skyffeln|Empty the dustpan
bag geb.Iis.bim-.nCs+.cQf!.bkz Knyt påsen|Tie the bag
cushion iBa.sko.Rib!.QBc+.pno.Qco Fluffa upp kudden|Plump the cushion
cloth+gleam dGx.nkf.wer~.cXo.nwd.Eks Fräscha upp ett bord|Freshen a table
-+gleam lcv.xed!.nak.spo~.wmb.Snu Klappa damm av händerna|Dust off hands

@mend i.repairObject 3 Reparera|Repairs
toolbox dGx_.IBo.rNd.GAr~.xki.cnd Ställ fram verktygslådan|Set down the toolbox
torch+beam Oco+.gbv-.ibu~.skt+.poh.Jba Lys i en springa|Light a gap
driver:screw qkp.Oia-.iBd+.okb-.IIs+.cBa Lossa skruvar|Undo screws
wrench:rag rna.snt-.Fed!.sbb+.rkr!.gkv Lossa en mutter|Loosen a nut
pliers:wire nkn.Ckt.xBa!.ooh.cBk.Ije Klipp till en ledning|Snip the wire
tape:wire Qbu.iXk+.xkd-.Ibz+.cxi-.Okl Linda isolering|Wrap insulation
gear:rag nkc.skp+.Cku-.Ijd_.rjf+.oNe Passa in reservdelen|Fit a spare part
hammer:nail obd.hah~.gBs!.qku.gBs!.xas Slå fast fästet|Hammer the bracket
driver:screw xIs.nBt+.eNr-.OOa+.fKr-.oMi Efterdra fästskruven|Secure the last screw
torch+gleam gNr.Qkt.sic-.Rnw~.uoo_.Qkb Kontrollera lagningen|Check the repair

@service i.serviceObject 3 Underhåll|Maintenance
clipboard:pen kba.Jio_.Icq-.CBk+.cbo.fKt Läs märkplåten|Read the model plate
brush+dust tne.jrd.Dax!.eiv-.zbs!.Okp Borsta ur springorna|Brush out gaps
can+mist iao.Sko-.nct!.obw.sdg.fif Blås rent filtret|Clear the filter
filter:cloth Jbi.nXi-.Qia+.Bmd-.icm.Oii Rengör filtret|Wipe the filter
oilcan:rag sNp.rks-.Cjd-.Xbs-.Qmu.rBc Olja gångjärnen|Oil the hinges
wrench:gear Jbd.Cka+.rkt-.Qsg+.FCw.OBd Spänn drivremmen|Tension a belt
wire:probe cik.Xdn.Qcd-.MOi.Iis+.nbq Prova en koppling|Test a connection
rag+gleam akb.eNv~.Qsu.xtd!.frh.ekt Putsa reglagen|Polish the controls
timer qkz.iBt.owf+.Okb~.jgo_.rbi Ta tid på en provkörning|Time a test cycle
pen:clipboard+gleam nci.Ica-.cIi+.Bks!.Qbu.cko Signera protokollet|Sign the service log

@washer i.doLaundry,i.practice.laundry,c.square.wash 3 Tvättdag|Wash day
laundry gdx.gGs!.icd.BBn_.Rfo.Bbi Hämta tvätten|Bring the washing
shirt:cloth xca.JQn.fot~.nld.ert.ibg Sortera färger|Separate colours
shirt jsm.cQn.rxq-.QQm+.jki.Qkm Läs tvättråden|Check care labels
jeans:coin lcq.nck-.Qxi.IBa!.qgu.oBb Töm fickorna|Empty pockets
shirt:basket Okn.cbi.bnq.ixf.EKr~.ges Fyll trumman|Load the drum
scoop:tin+dust ead.skn-.Ccd~.nfi.mpw-.gCs Dosera tvättmedel|Measure detergent
soap+pour nqp.oKt.QXf-.rFw-.eKs-.kcz Häll i sköljmedel|Add softener
- rhs.ekv.iib-.iXv!.oan.pcc Tryck igen luckan|Press the hatch shut
- olk.rrn-.Cis+.onw-.fkw!.qoa Välj program och starta|Set the wash cycle
laundry+drop dvs.Bav.iXx_.jco.sbo.cea Ta ut blöt tvätt|Unload wet laundry

@line c.square.dry0 O Tvättlinan|Clothesline
rope elk.ith.soh!.uuh_.wij.qea Sträck ut linan|Stretch the line
shirt+drop Ggs.iBn-.nnp.qou!.rfw.sso Skaka ut en skjorta|Snap out a shirt
shirt:peg coa.oku_.phh.Cpp!.Hcu.wob Fäst första ärmen|Pin the first sleeve
peg:shirt Jcb.Tun_.ith!.uot.cki.Ocn Nyp fast den andra|Clip the other cuff
sock:sock ikc.Rnd.Jco.hqu_.vna.ooq Para ihop strumpor|Match the socks
towel ckn.Bbx_.ffw!.upj~.oqo.rrf Kasta över en handduk|Drape a towel
jeans:peg ocd.tsw.uoc~.HCb.cio.nsu Häng byxan i linningen|Hang by the waist
peg:peg ook.PHa+.tuo-.sko.ulo-.oqp Flytta två klädnypor|Shift two pegs
blanket qoj.ueo.Hqh-.oct.cbi.dwz Känn efter fukt|Check for dampness
laundry ejb.huh~.ppu.JCo.gda_.ikb Ta ner tvätten|Take in the laundry

@dryer c.square.dry1 3 Varm tvätt|Warm laundry
filter+dust Qcm.XLa-.gua!.otk-.gkw!.IBn Töm luddfiltret|Clear lint
towel:laundry ggx.gBw.csa.ixe~.Frw.gAe Lägg in handdukar|Load towels
- ncd.Rkf-.gks!.ibn.oqu.ckd Stäng torktumlaren|Close the dryer
- cku.rnf+.Fnf-.pkw!.ncb.Bcn Starta skonsam torkning|Start a gentle dry
laundry+steam Bkr.dvv_.clx~.ico.Qju.nao Lyft ut varma plagg|Lift out warm clothes
shirt arr.shu.nuo.Iqn~.ooe.RRc Kolla sömmarna|Check the seams
sock:sock bkg.Cbo.Iim-.xXi+.xks.iiz Rulla ihop ett par|Roll a pair
towel ooi.cIn+.ikc-.xio.Ikk.Bdb Vik en handduk|Fold a towel
shirt nnb.Fko.pjc~.iXc.cin.cks Vik ärmarna inåt|Fold in the sleeves
laundry+gleam BBs.xcd.nke+.JBb.gkr~.eld Lägg undan högen|Put the stack away
`
