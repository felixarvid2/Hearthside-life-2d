export default `
#meals Runt bordet|At the table
@dinner eat.plated S Varm middag|Dinner
cloth kbi.Bic.noo.sso~.ixs.BBn Vik en servett|Fold a napkin
fork:meal fkf.kid.IBa!.xBa.Rbd Samla ihop en tugga|Gather a forkful
fork:meal Okn.cka-.Qbu.mkd+_.Jin.naz Smaka försiktigt|Taste carefully
fork:meal+steam XBa.Rks.Jbo_.nqg.jki.IBa Blås på maten|Blow to cool
fork:meal beb.Nna.Xks-.cJq.mia+.qkn Sista ärtan på gaffeln|Balance a pea
cup:meal nks.Qku.Iin~.mib-.qlo.kkn Drick mellan tuggorna|Take a sip
bread:meal+crumbs cbe.jbu+.miq.xci-.nkl.bAo Doppa en brödbit|Dip bread in sauce
fork:meal ckn.BAa-.csi.Jao.mka+!.niz Skrapa mot kanten|Scrape the rim
cloth:plate nBb.ibn.Jcm.mca~.yki.caz Torka mungipan|Wipe one corner
plate:fork ggz.Ikt.Bin.nia-.eKw.fXt Skjut undan tallriken|Slide the plate aside

@handheld eat.handheld S Från bageriet|From the bakery
loaf:plate Akd.Oco.Bka+.cBb.Qqu_.ikz Känn värmen|Feel the warmth
bread:plate cki.XIa-.cku!.nkz.Bbo Bryt av en bit|Break off a piece
toast:cloth bbi.cBn.Qbo-.mko+.iid.qni Ta en ordentlig tugga|Take a big bite
crumb:plate+crumbs Okg.IBd-.xBa!.Qni.mia.nkd Plocka upp smulor|Pick up crumbs
toast:plate Jkd.sbi.Qka_.cmo-.Jbo!.Bim Rädda fyllningen|Save the filling
cup:bread cka.qno.mbb-.quu_.ncb.oki Växla till drycken|Switch to the drink
bread:cloth+crumbs sbi.xko+.nii+.jcu~.mco.ikd Ät från andra hörnet|Bite the other corner
cloth:plate nbc.Ikn-.mkn.Jkd.jco-.obi Dutta på hakan|Dab the chin
bread:plate+crumbs Xka.cJc.mbo!.kba~.xbi.mbi- Dela sista biten|Split the last piece
cloth:plate eiw.iin_.zBa.OKi.ikw.ebf Samla ihop efter fikat|Collect the dishes

@snack i.grabSnack,i.buyVendingSnack - Mellanmål|Snack time
bag nax.gEv.ock.bko.skt+.cfb Få fatt i påsen|Catch the packet
bag bks.cic.JJt.rno!.cib.zla Dra isär flikarna|Pull the tabs apart
-:bag nkn.xia-.mBb.Cks!.nia.Lkl Leta längst ner|Reach to the bottom
crisp:bag xBi.sbu.eko.Jkg_.mio!.kkl Håll upp ett chips|Inspect a crisp
bar:wrapper cck.BBd+.iia-.ooe!.mgq.bbn Skala av pappret|Peel back the wrapper
crisp:bag+crumbs biq.ixa.qkn!.mkn!.sgo.mgb Ät två på raken|Crunch two in a row
bag+crumbs Jkg.nau-.mmm-.qku-.Ola Häll ut smulorna|Tip out the crumbs
apple Qbu.cai-.jkn.mfo!.Qcb+.nlb Vrid och bit|Turn and bite
wrapper ooz.cit!.BBi.xcd!.iik-.abl Krama ihop omslaget|Scrunch the wrapper
cloth+crumbs bks.Xdn.ons!.nxb+.eEg!.qbo Borsta av tröjan|Brush off the crumbs

@coffee i.makeCoffee 3 Nybryggt|Fresh coffee
cup dkr.Oib.jci~.nbn-.gds Värm koppen|Warm the cup
spoon:tin jbu.Xks.ika.gla-.Sbo+.Bka Mät upp kaffe|Measure the grounds
jug:cup+pour nno.Qki-.CBa-.IBd-.Jku_.gkf Häll långsamt|Pour slowly
cup:plate+steam Bkc.sbu.cia~.jbo_.ocn Njut av doften|Take in the aroma
sugar:cup+drop jBu.qbo.Xkd!.Cbu~.nin Släpp i socker|Drop in sugar
spoon:cup+steam Oib.cBn.xid.Ika!.Bka-.xia!.Oco Rör runt kanten|Stir around the edge
jug:cup+froth eaf.Sbo.Qaa-.cbi-.Xks-.oBo Häll ett skummönster|Swirl the foam
cup:cloth cka.xia-.jkb~.mdn-.sbu-.nbi Ta första klunken|Take the first sip
cup+steam bci.Iin.Jcb.qmq_.ccb.nag Kupa händerna|Cup both hands
cup:plate bbo.icd-.Zis-.Jnu.rbf.gkv Sätt ner på fatet|Set down the cup

@counter i.buyCoffee,i.buyPastry,i.buySandwich,i.buyVendingDrink - Vid disken|At the counter
wallet gaq.iad-.ckn.Oiu.npw Kolla plånboken|Check the wallet
- qig.Jcn_.nka.fnt!.eae.cbn Peka på valet|Point to a choice
coin:wallet Kik.Iia.qub.Cbs.sce+.nBi Räkna växeln|Count change
bankcard:wallet ean.oka-.Fxw~.wkr.nqg.csk Blippa kortet|Tap the card
receipt:wallet wom.rkn.JBi_.xBa-.IIc.kdo Läs kvittot|Read the receipt
order ekf.fKw~.oaw-.Qbo+.BIc Ta emot beställningen|Accept the order
order:cloth cbb.Obq.sJu-.Qcd+.xaq.oin Kontrollera att allt är med|Check the order
order bkg.nsb.cka-.Jco_.mBb-.oba Prova direkt|Try it at once
order rae.Jkb.nkd_.meu-.ckm.oJt Vänd dig från disken|Turn from the counter
order+gleam axb.bci.Ncn-.Qbo.spu_.eko Tacka med en vinkning|Wave thanks

@toast i.makeToast 3 Brödrosten|Toaster
bread:bread oib.nlo.Ckb-.sia-.JBu.Qbb Jämför skivorna|Compare slices
bread ckn.Qcu-.OBs~.gAf.iEs!.rkn Sätt i första skivan|Fit the first slice
-:bread kbo.cxn-.ixd~.iZs.eew.bki Fyll andra facket|Fill the other slot
- oak.rkf-.eGs!.egs_.okn+.nnz Tryck ner spaken|Press down the lever
- bcn.Cka.nkt-.FBf+.FBf-_.rxn Vrid rostningsreglaget|Set browning
- kkb.Ria.Bir~.raa_.Qpg.Ibo Kika efter färg|Peek at the colour
-+popToast GBn.bcs!.nnh.qqu!.sae.ooo Fånga det som hoppar upp|Catch the pop
toast kks.Cia!.jku.oao!.spt.qeu Växla hand på varmt bröd|Shake a hot slice
knife:toast+crumbs ccd.Xib.rka-.Xid!.Okn.Ibb Jämna ut smöret|Smooth the butter
toast:plate Jcd.bik.JBo~.mna!.xki.OBn Bit av en kant|Bite the crust

@cooler i.blendSmoothie 3 Smoothie|Fruit smoothie
apple:berries Egv.bkn.JQb_.nio.ycs+.ooz Välj frukten|Choose fruit
knife:apple+slice nbb.Cka!.ide.mki.xBs!.okz Tärna ett äpple|Dice an apple
berries:jug+berries kck.Qnu~.xku-.Iad-.cik!.Qbz Fyll på med bär|Add the berries
ice:jug+drop ebs.Jcg.xid!.Pko.CBa!.OBd Släpp ner is|Drop in ice
lid:jug Bls.fot.Ibn+.Xis!.nBs_.Oaa Sätt fast locket|Fit the lid
jug+froth eaf.rBs-.OOd!.OBi!.cKa!.nIo Håll emot skakningarna|Brace against the shake
jug:glass+pour Qkl.Sbt-.IBb-.Iia-_.kco.rrz Fyll ett högt glas|Fill a tall glass
straw:glass Qbu.xbn-.cBz.ikd_.Qkn.sae Sätt i ett sugrör|Place a straw
glass jBo.ncq.biu_.mkn~.cBn.Jct Drick genom sugröret|Sip through a straw
glass:cloth nbo.Cda_.qqm!.odb.sau_.xcq Rys till av kylan|Shiver from the chill

@oven i.microwaveMeal 3 Mikrovågsugn|Microwave
box:lid gbx.Bdd+.IBm-.nsu!.nEn.oio Lossa locket|Loosen the lid
box:fork opw.Cin-.cxd!.nxb+.QCa!.cbb Gör lufthål|Vent the lid
box cbc.rin.nNw~.fMt_.eKf!.bkl Ställ in matlådan|Put the food inside
- naa.fkw.eie-.rds!.fAt.Nin Stäng luckan|Shut the door
- Jbu.okt!.faw!.oko.fni!.cap Ställ in minuter|Punch in the time
- nkz.qkg_.Jcd~.Qpi.wae.cai Följ snurrplattan|Watch it turn
-+gleam bdp.nnu!.qcq-.jeu!.owt.ikn Hör signalen|Hear the beep
mitten:box+steam icc.wKe~.nxa.Qnb+.BBi.gGs Lyft ut med handske|Lift with a mitt
fork:box+steam nar.xks.Bkd!.Cib-.jnu.mci-.okn Testa temperaturen|Test the temperature
fork:box ckq.Bdi+.Qbu.mau+!.caa.nxn Ät direkt ur lådan|Eat from the box

@picnic i.havePicnic OS Picknick|Picnic
basket dds_.Iiv.Bii.Nid.ikd_.nds Ställ fram korgen|Put down the basket
blanket ckn_.Qnu.ooh!.wwr.dgx_.rbs Bred ut filten|Spread the blanket
basket ccd.gkw-.Bsl.oSt.kkb.enn Fäll upp locken|Open both lids
plate:plate dgs.IBc.Egw!.inb.gEl!.bik Dela ut fat|Pass out plates
apple:cloth Qkn.cin-.ixn!.Qca+.nMk.Bbu Putsa ett äpple|Polish an apple
jug:glass+pour rkt.sIo-.ciq-.XBc-.nko.eas Servera saft|Pour cordial
toast:plate cki.jqd.qcn_.mkn!.oab.nJg Ta en tugga ute|Take a bite outside
-:apple ags.Nca.Swu!.pQe~.cnd.Ock Schasa bort en fluga|Shoo a fly
glass:berries bbs_.cda.nBu.Pot~.mbo-.OBz Skåla i gräset|Toast on the grass
wrapper:basket nlo.cCd-.xka.ziv!.cic+.Gkx Packa ihop skräpet|Pack up wrappers

@place c.layTable - Duka|Set the table
cloth gkl.iko-.sni.fro!.eww_.gEs Skaka ut duken|Shake out the cloth
cloth ciw.Fin.wfw~.eEr.iEs.rwz Släta ut hörnen|Smooth out corners
plate:plate ckb.Ibu.Efw~.gXv.cil.bkn Lägg ut tallrikarna|Set out plates
fork:knife oin.jno+.wkg-.eGs!.cAd.Rwa Bestick på var sida|Lay the cutlery
glass:glass Bcn.iro.giv!.cbu.ekw!.gEl Ställ glasen i rad|Line up glasses
cloth nkk.Ick.Qim-.xic!.Bbs.sor Vik en solfjäder|Fold a fan
basket kls.Icd.nCt.eNf_.OBi.eBw Ställ fram brödet|Bring the bread
vase:leek ieg.cnb.oMt.iCd!.irw.kxz Ordna en bukett|Arrange flowers
candle+gleam gaq.Qgo.Cka-.BId_.fni-.skz Tänd ett ljus|Light a candle
- ccn.rdr-.eeo.bbi~.psh!.fnw Vinka till bordet|Call everyone over
`
