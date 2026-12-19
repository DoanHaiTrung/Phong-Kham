FROM mcr.microsoft.com/dotnet/sdk:8.0 AS build
WORKDIR /src
COPY backend/NguoiDung/NguoiDung.csproj backend/NguoiDung/
COPY backend/Shared/BLL/BLL.csproj backend/Shared/BLL/
COPY backend/Shared/DAL/DAL.csproj backend/Shared/DAL/
COPY backend/Shared/Model/Model.csproj backend/Shared/Model/
RUN dotnet restore backend/NguoiDung/NguoiDung.csproj
COPY backend/NguoiDung/ backend/NguoiDung/
COPY backend/Shared/ backend/Shared/
RUN dotnet publish backend/NguoiDung/NguoiDung.csproj -c Release -o /app/publish --no-restore

FROM mcr.microsoft.com/dotnet/aspnet:8.0 AS runtime
WORKDIR /app
COPY --from=build /app/publish .
ENV ASPNETCORE_URLS=http://+:8080
EXPOSE 8080
ENTRYPOINT ["dotnet", "PhongKham.API.dll"]
