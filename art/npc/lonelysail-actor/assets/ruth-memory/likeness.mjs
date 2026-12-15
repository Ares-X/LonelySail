// Editable metres normalized into the shared Actor eye-space (one local
// unit is one pixel at source view). Y is down, +Z is toward the camera.
export const sections=[
 // y, width/2, front, back, centre X
 [-55,1.2,6,-4,-1],[-54,10,15,-17,-1],[-51,18,20,-26,-1],
 [-46,26,26,-33,-1],[-39,31,30,-39,-1],[-30,34,34,-42,-.5],
 [-21,34.5,36,-42,-.5],[-13,33.5,35,-41,0],[-6,32.5,34,-40,0],
 [0,31.9,32.6,-37,0],[7,32.8,33.5,-35,.3],[14,33.3,34.3,-33,.3],
 [21,30.7,34,-31,.4],[27,27,31,-28,.4],[33,22,28,-23,.6],
 [38,15.4,25,-18,.5],[40,10,21,-15,.6],[42,1.2,9,-4,.6]
];
export const identity=Object.freeze({
 id:'ruth-memory-05', age:5, heightM:1.08, headM:.22,
 kind:'memory-stage-candidate', familyFeatures:['deep navy scarf','chestnut hair swept from the same side','dark hazel eyes'],
 scene:'father’s ship lantern / watches sails leave; no adult work or new dialogue',
});
export const eyeTargets=[[-15.2,-.7],[14.8,-.2]];
export const seam={zPerEyeUnit:1/64,browY:-7.3,noseY:11.4,mouthY:25.8};
