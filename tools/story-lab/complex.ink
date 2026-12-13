EXTERNAL flag(id)

// Each printed id is one eligible action, in priority order.
~ temp claims = INT(flag("photo")) + INT(flag("saul")) + INT(flag("jonah") && flag("letter"))
~ temp n = claims + INT(flag("ice")) + INT(flag("note"))
{ n >= 2 && !flag("confirmed"): confirm }

{ flag("mailbag") && !flag("pouchSeen"): pouch }
{ flag("mailbag") && !flag("pouchSeen"): stale }
{ flag("mailbag") && !flag("extraSeen"): extra }

{ flag("working"): tess }
{ flag("danger"): rescue }
{ flag("missing"): pip }
{ flag("working") || flag("missing"): records }

{ flag("wet") && !flag("opened") && !flag("kept"): open }
{ flag("wet") && !flag("opened") && !flag("kept"): keep }
{ flag("opened") && flag("delivered"): sleepwalk }
{ flag("kept"): safe }

{ flag("east") && flag("cable"): wary }
{ flag("east") && !flag("cable"): admit }
{ flag("freed"): logbook }
{ not flag("freed") && flag("temple"): mural }
-> END
