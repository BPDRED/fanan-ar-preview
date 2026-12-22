# Sources and credits

This independent 3D reconstruction uses the [Elemento Edition Montlhéry collection](https://elementoedition.com/products/car-edition-nespresso-machine-box) as its reference. The leather, houndstooth, front panel and starting image incorporate details from Elemento Edition product images. The products, photographs, marks and designs belong to their respective owners. No official affiliation or manufacturer certification is implied.

The Fanan icon and wordmark are vector reconstructions of the [Fanan profile artwork](https://www.instagram.com/fanan_ma/). They appear in the viewer and on the customized packaging, capsule seals, patterned cups and leather box.

## Vehicle

[Free Porsche 911 Carrera 4S](https://sketchfab.com/3d-models/free-porsche-911-carrera-4s-d01b254483794de3819786d93e0e1ebf) by Lionsharp Studios / Karol Miklas. Asset obtained from the [PlayCanvas model example](https://developer.playcanvas.com/assets/porsche-911-carrera-4s.glb). The original and adapted car are licensed under [Creative Commons Attribution-ShareAlike 4.0 International](https://creativecommons.org/licenses/by-sa/4.0/). The mesh has been rescaled, simplified, quantized and compressed, the wheels straightened, the plate and floor removed, the cabin detailed, the textures resized and the finish changed to silver. Preserve the author, source, license and change notices when reusing or sharing the car.

In AR 09 the doors were separated along their real lines and given hinges, a simple cabin was added, the body was resurfaced in silver metallic and the shapes were reduced for each quality. The adapted car stays under CC BY-SA 4.0.

[2019 BMW i8 Roadster](https://sketchfab.com/3d-models/2019-bmw-i8-roadster-be86c11531c0485990aff2b79fdbe997) by Anders Chin, licensed under [Creative Commons Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/). File from the [Objaverse](https://huggingface.co/datasets/allenai/objaverse) library. Adapted: rescaled to 1:18, doors and folding roof separated, paint, lights, glass, wheels and cabin reworked, shapes reduced for each quality. The author's page is the only record of where the original shape comes from. This car is shown as a study and is not for sale.

Porsche, BMW, i8 and their badges are trademarks of their owners. Fanan has no link with them.

## Photoreal chest

The chest, stitches, cloth, coffee machine, milk frother, cups and leather box in AR 09 were rebuilt in Blender 4.5.18. Leather grain comes from [Leather029](https://ambientcg.com/view?id=Leather029) by ambientCG, CC0. Product photos were used for looking and measuring only. None of their pixels are in these files.

## Lighting and references

[Studio Small 08](https://polyhaven.com/a/studio_small_08) from Poly Haven, CC0, reduced and encoded for the viewer with added studio lighting. The [CitiZ](https://elementoedition.com/products/leather-wrapped-nesspresso-citiz), [Aeroccino](https://elementoedition.com/products/milk-frother-machine-nespresso-aeroccino-3), [Fuoco](https://elementoedition.com/products/fuoco-n-01-intenso-espresso-10-aluminium-capsules) and [Terra](https://elementoedition.com/products/terra-n-02-brazil-single-origin-10-aluminium-capsules) listings informed the accessory designs.

## Libraries distributed with the viewer

### three

The MIT License

Copyright © 2010-2025 three.js authors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.

### fflate

MIT License

Copyright (c) 2026 Arjun Barrett

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
### qrcode-generator

The MIT License. Copyright (c) 2009 Kazuhiko Arase, http://www.d-project.com/. The permission and warranty terms are the same as for three above. It draws the code that opens a design on a phone. The word QR Code is a registered trademark of DENSO WAVE INCORPORATED.

### meshoptimizer decoder

The MIT License. Copyright (c) 2016-2025 Arseny Kapoulkine. The permission and warranty terms are the same as for three above. It unpacks the detailed 3D models.

## AR preview

For supported mobile browsers the camera tracking option loads the [8th Wall engine binary 1.0.0](https://cdn.jsdelivr.net/npm/@8thwall/engine-binary@1.0.0/LICENSE) from jsDelivr. The optional hand experiment loads [MediaPipe Tasks Vision](https://github.com/google-ai-edge/mediapipe/blob/master/LICENSE) from jsDelivr and Google's [Hand Landmarker](https://ai.google.dev/edge/mediapipe/solutions/vision/hand_landmarker) model. These resources are requested separately by the browser. The preview processes camera frames locally.
