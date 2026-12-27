import cv2,json
from pathlib import Path
base=Path(__file__).resolve().parent
im=cv2.imread(str(base.parents[1]/'Website/bookshelf-studies/05-project-shelf-empty.png'))
hsv=cv2.cvtColor(im,cv2.COLOR_BGR2HSV)
mask=cv2.inRange(hsv,(24,40,24),(85,255,240));roi=mask*0;roi[160:425,355:715]=mask[160:425,355:715]
contours,_=cv2.findContours(roi,cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_SIMPLE)
out=[]
for c in contours:
 if cv2.contourArea(c)<14:continue
 pts=cv2.approxPolyDP(c,1.2,True)[:,0,:].tolist()
 if len(pts)>=3:out.append(pts)
(base/'ivy-contours.json').write_text(json.dumps(out));print(len(out),'registered leaf contours')
