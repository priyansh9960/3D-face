import cv2,numpy as np,mediapipe as mp
from mediapipe.tasks.python import vision,BaseOptions
im=cv2.imread('photo.jpg');print(im.shape)
x0,y0,x1,y1=340,320,600,580
c=cv2.resize(im[y0:y1,x0:x1],None,fx=4,fy=4,interpolation=cv2.INTER_LANCZOS4);cv2.imwrite('crop.png',c)
d=vision.FaceLandmarker.create_from_options(vision.FaceLandmarkerOptions(base_options=BaseOptions(model_asset_path='face_landmarker.task'),output_facial_transformation_matrixes=True,output_face_blendshapes=True,min_face_detection_confidence=.2))
r=d.detect(mp.Image(image_format=mp.ImageFormat.SRGB,data=cv2.cvtColor(c,cv2.COLOR_BGR2RGB)))
print(len(r.face_landmarks))
if r.face_landmarks:
    L=np.array([[p.x*c.shape[1],p.y*c.shape[0],p.z*c.shape[1]] for p in r.face_landmarks[0]]);np.save('lm.npy',L)
    print(r.facial_transformation_matrixes[0]);print({b.category_name:round(b.score,2) for b in r.face_blendshapes[0] if b.score>.15})
    v=c.copy()
    for p in L: cv2.circle(v,(int(p[0]),int(p[1])),2,(0,255,0),-1)
    cv2.imwrite('crop_lm.png',np.hstack([c,v]))
